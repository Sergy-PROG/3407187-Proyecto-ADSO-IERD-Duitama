const pool = require('../config/database.cjs');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { HttpError, responderError } = require('../utils/http.cjs');
const { esFechaISO, validarPassword } = require('../utils/helpers.cjs');
const { situacionEstudiante } = require('../services/acceso.cjs');
const correo = require('../services/correo.cjs');
const { estadoDeAcceso, respuestaSuspension } = require('../services/sanciones.cjs');
const { POLITICAS_VERSION } = require('../config/politicas.cjs');
require('dotenv').config({ quiet: true });

const SALT_ROUNDS = 10;
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hora
// Solo los acudientes se registran por su cuenta. Los profesores y administradores los crea un administrador
// (permitirlo públicamente dejaría que cualquiera se hiciera administrador y accediera a todo el sistema).
const ROLES_AUTOREGISTRO = ['acudiente'];
const SELECT_SAFE = 'id, documento, nombre, email, rol, apodo, telefono, cumpleanos, foto, sexo, parentesco, eps, arl, estado, fecha_registro';

const usuarioPublico = (u) => ({
  id: u.id, nombre: u.nombre, email: u.email, rol: u.rol, apodo: u.apodo, telefono: u.telefono,
  cumpleanos: u.cumpleanos, foto: u.foto, sexo: u.sexo, parentesco: u.parentesco, documento: u.documento
});

// ===== LOGIN =====
// Orden: 1) credenciales (sin revelar nada si fallan) 2) cuenta activa
// 3) si es ESTUDIANTE, sus pagos: sin inscripción/matrícula pagada no entra y
// se le dice exactamente qué falta. El acudiente SÍ entra (necesita entrar para pagar).
const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Correo y contraseña son requeridos' });
    }

    const [rows] = await pool.query('SELECT * FROM usuario WHERE email = ?', [email]);
    const user = rows[0];
    const coincide = user ? await bcrypt.compare(password, user.contrasena) : false;
    if (!coincide) {
      return res.status(401).json({ success: false, error: 'Credenciales incorrectas' });
    }

    if (user.estado === 'inactivo') {
      return res.status(403).json({ success: false, code: 'CUENTA_INACTIVA', error: 'Tu cuenta está inactiva. Comunícate con la escuela.' });
    }

    // Medida disciplinaria vigente (suspensión temporal o bloqueo): no entra y se le dice por qué norma
    const acceso0 = await estadoDeAcceso(user.id);
    if (acceso0.sancion) return res.status(403).json(respuestaSuspension(acceso0.sancion));

    if (user.rol === 'estudiante') {
      const acceso = await situacionEstudiante(user.id);
      if (!acceso.activo) {
        return res.status(403).json({
          success: false, code: 'ACCESO_BLOQUEADO', situacion: acceso.situacion,
          error: acceso.mensaje,
          detalle: { resumen: acceso.resumen, siguiente_pago: acceso.siguiente_pago }
        });
      }
    }

    const token = jwt.sign({ id: user.id, email: user.email, rol: user.rol }, process.env.JWT_SECRET, { expiresIn: '7d' });
    res.json({ success: true, token, user: usuarioPublico(user) });
  } catch (error) {
    console.error('Error en login:', error);
    res.status(500).json({ success: false, error: 'Error del servidor' });
  }
};

// ===== REGISTRO =====
// Autoregistro de acudiente, profesor o administrador. Los HIJOS no se
// registran aquí: el acudiente los agrega con el botón "+" de su panel
// (POST /api/acudientes/hijos). Los estudiantes no se autoregistran.
// NOTA: profesor/administrador quedan activos sin aprobación previa; en un
// despliegue real conviene un código de invitación o aprobación manual.
const register = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { nombre, email, password, telefono, cumpleanos, sexo, parentesco, documento, eps, arl, especialidadIds } = req.body;
    const rol = req.body.rol || 'acudiente';

    if (req.body.aceptaPoliticas !== true) {
      throw new HttpError(400, 'Debes aceptar las normas de uso y la política de privacidad para registrarte');
    }
    if (!ROLES_AUTOREGISTRO.includes(rol)) {
      throw new HttpError(400, 'Solo los acudientes se registran por su cuenta. Los estudiantes los registra su acudiente y los profesores y administradores los crea un administrador.');
    }
    if (!nombre || !email || !password || !sexo) {
      throw new HttpError(400, 'Nombre, correo, contraseña y sexo son obligatorios');
    }
    validarPassword(password);
    if (rol === 'acudiente' && (!parentesco || !telefono)) {
      throw new HttpError(400, 'Parentesco y teléfono son obligatorios para el acudiente');
    }
    if (cumpleanos && !esFechaISO(cumpleanos)) throw new HttpError(400, 'La fecha de nacimiento no es válida');

    await conn.beginTransaction();

    const [existente] = await conn.query('SELECT id FROM usuario WHERE email = ?', [email]);
    if (existente.length) throw new HttpError(409, 'Ya existe una cuenta con ese correo');
    if (documento) {
      const [dup] = await conn.query('SELECT id FROM usuario WHERE documento = ?', [documento]);
      if (dup.length) throw new HttpError(409, 'Ya existe una cuenta con ese documento');
    }

    const hash = await bcrypt.hash(password, SALT_ROUNDS);
    const [resultado] = await conn.query(
      `INSERT INTO usuario (nombre, email, contrasena, rol, telefono, cumpleanos, sexo, parentesco, documento, eps, arl,
                            politicas_version, politicas_aceptadas_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [nombre, email, hash, rol, telefono || null, cumpleanos || null, sexo,
        rol === 'acudiente' ? parentesco : null, documento || null, eps || null, arl || null, POLITICAS_VERSION]
    );
    const id = resultado.insertId;

    if (rol === 'profesor' && Array.isArray(especialidadIds) && especialidadIds.length) {
      await conn.query('INSERT INTO profesor_especialidad (profesor_id, especialidad_id) VALUES ?', [especialidadIds.map((e) => [id, e])]);
    }

    await conn.commit();
    res.status(201).json({ success: true, user: { id, nombre, email, rol } });
  } catch (error) {
    await conn.rollback();
    responderError(res, error, 'register');
  } finally {
    conn.release();
  }
};

// ===== PERFIL PROPIO =====
const getProfile = async (req, res) => {
  try {
    const [rows] = await pool.query(`SELECT ${SELECT_SAFE} FROM usuario WHERE id = ?`, [req.userId]);
    if (!rows.length) return res.status(404).json({ success: false, error: 'Usuario no encontrado' });
    res.json({ success: true, user: rows[0] });
  } catch (error) {
    console.error('Error en getProfile:', error);
    res.status(500).json({ success: false, error: 'Error del servidor' });
  }
};

// La foto llega como data URL (base64). El frontend la reduce a ~256 px (≈20-40 KB);
// aquí se valida el formato y se limita el tamaño para no llenar la base de datos.
const FOTO_MAX_CARACTERES = 300000; // ≈ 220 KB de imagen
const FOTO_DATA_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

function validarFoto(foto) {
  if (foto === null) return null;                       // quitar la foto
  if (typeof foto !== 'string') throw new HttpError(400, 'La foto no es válida');
  if (foto.startsWith('data:')) {
    if (foto.length > FOTO_MAX_CARACTERES) {
      throw new HttpError(413, 'La imagen es demasiado grande. Elige una más pequeña (desde el perfil se reduce sola).');
    }
    if (!FOTO_DATA_URL.test(foto)) throw new HttpError(400, 'La imagen debe ser JPG, PNG o WebP');
    return foto;
  }
  if (/^https?:\/\/\S{1,500}$/.test(foto)) return foto;
  throw new HttpError(400, 'La foto debe ser una imagen o un enlace http(s)');
}

const CAMPOS_PERFIL = ['nombre', 'apodo', 'telefono', 'cumpleanos', 'foto'];

// Actualización PARCIAL: un campo que no se envía no se toca (antes, guardar
// solo la foto borraba el teléfono y la fecha de nacimiento). Enviar "" lo borra.
const updateProfile = async (req, res) => {
  try {
    const cambios = {};
    for (const campo of CAMPOS_PERFIL) {
      if (req.body[campo] === undefined) continue;
      cambios[campo] = req.body[campo] === '' ? null : req.body[campo];
    }
    if ('nombre' in cambios) {
      if (!cambios.nombre || !String(cambios.nombre).trim()) throw new HttpError(400, 'El nombre no puede quedar vacío');
      cambios.nombre = String(cambios.nombre).trim();
    }
    if (cambios.cumpleanos && !esFechaISO(cambios.cumpleanos)) throw new HttpError(400, 'La fecha de nacimiento no es válida');
    if ('foto' in cambios) cambios.foto = validarFoto(cambios.foto);

    const columnas = Object.keys(cambios);
    if (!columnas.length) throw new HttpError(400, 'No hay ningún cambio para guardar');

    if ('foto' in cambios) {
      const [actual] = await pool.query('SELECT foto FROM usuario WHERE id = ?', [req.userId]);
      if (actual[0]?.foto && actual[0].foto !== cambios.foto) {
        await pool.query('INSERT INTO historial_foto (usuario_id, foto_url) VALUES (?, ?)', [req.userId, actual[0].foto]);
      }
    }
    // Los nombres de columna salen de la lista fija CAMPOS_PERFIL (nunca del cliente).
    await pool.query(
      `UPDATE usuario SET ${columnas.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
      [...columnas.map((c) => cambios[c]), req.userId]);

    const [rows] = await pool.query(`SELECT ${SELECT_SAFE} FROM usuario WHERE id = ?`, [req.userId]);
    res.json({ success: true, message: 'Perfil actualizado', user: rows[0] });
  } catch (error) {
    responderError(res, error, 'updateProfile');
  }
};

const getHistorialFoto = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT id, foto_url, fecha_cambio FROM historial_foto WHERE usuario_id = ? ORDER BY fecha_cambio DESC', [req.userId]);
    res.json(rows);
  } catch (error) {
    console.error('Error en getHistorialFoto:', error);
    res.status(500).json({ error: 'Error del servidor' });
  }
};

// ===== RECUPERAR CONTRASEÑA =====
// 1) forgot-password: genera un token de un solo uso (se guarda solo su hash,
//    vence en 1 hora) y envía por correo un enlace a la pantalla
//    /restablecer-contrasena?token=...&email=...
// 2) reset-password: valida el token contra su hash y guarda la nueva clave.
// La respuesta de (1) es SIEMPRE la misma exista o no el correo (no permite
// averiguar qué correos están registrados).
const DOMINIO_ESTUDIANTE = '@estudiante.escuelafutbol.local'; // correos internos de los hijos: no reciben mensajes

const urlFrontend = () => (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '');

const forgotPassword = async (req, res) => {
  try {
    const email = String(req.body.email || '').trim();
    if (!email) return res.status(400).json({ success: false, error: 'El correo es requerido' });

    const generica = {
      success: true,
      message: 'Si el correo está registrado, te enviamos un mensaje con el enlace para restablecer tu contraseña. Revisa también la carpeta de spam.'
    };
    const [rows] = await pool.query('SELECT id, nombre, estado FROM usuario WHERE email = ?', [email]);
    if (!rows.length || rows[0].estado === 'inactivo' || email.toLowerCase().endsWith(DOMINIO_ESTUDIANTE)) {
      return res.json(generica);
    }

    const crudo = crypto.randomBytes(32).toString('hex');
    const hash = crypto.createHash('sha256').update(crudo).digest('hex');
    await pool.query('UPDATE usuario SET reset_password_token = ?, reset_password_expires = ? WHERE id = ?',
      [hash, new Date(Date.now() + RESET_TOKEN_TTL_MS), rows[0].id]);

    const enlace = `${urlFrontend()}/restablecer-contrasena?token=${crudo}&email=${encodeURIComponent(email)}`;
    try {
      await correo.enviarRestablecimiento({ to: email, nombre: rows[0].nombre, enlace, minutos: RESET_TOKEN_TTL_MS / 60000 });
    } catch (error) {
      // Al cliente se le responde igual (no revelar nada); el fallo queda en el log del servidor.
      console.error('No se pudo enviar el correo de restablecimiento:', error.message);
    }

    // Solo demostración sin correo: el enlace viaja en la respuesta. Nunca con SMTP configurado salvo que se pida.
    const exponer = process.env.EXPOSE_RESET_TOKEN === 'true' || (process.env.NODE_ENV !== 'production' && !correo.correoConfigurado());
    if (exponer) return res.json({ ...generica, devToken: crudo, devEnlace: enlace });
    res.json(generica);
  } catch (error) {
    console.error('Error en forgotPassword:', error);
    res.status(500).json({ success: false, error: 'Error del servidor' });
  }
};

const resetPassword = async (req, res) => {
  try {
    const { token, newPassword } = req.body;
    const email = String(req.body.email || '').trim();
    if (!token || !email || !newPassword) return res.status(400).json({ success: false, error: 'Todos los campos son requeridos' });
    try { validarPassword(newPassword); } catch (e) { return res.status(400).json({ success: false, error: e.message }); }

    const hash = crypto.createHash('sha256').update(String(token)).digest('hex');
    const [rows] = await pool.query(
      'SELECT id, nombre FROM usuario WHERE email = ? AND reset_password_token = ? AND reset_password_expires > NOW()', [email, hash]);
    if (!rows.length) return res.status(400).json({ success: false, error: 'El enlace es inválido o ya expiró. Solicita uno nuevo.' });

    await pool.query(
      'UPDATE usuario SET contrasena = ?, reset_password_token = NULL, reset_password_expires = NULL WHERE id = ?',
      [await bcrypt.hash(newPassword, SALT_ROUNDS), rows[0].id]);

    // Aviso de seguridad: si no fue el dueño de la cuenta, se entera.
    correo.enviarContrasenaCambiada({ to: email, nombre: rows[0].nombre })
      .catch((error) => console.error('No se pudo enviar el aviso de cambio de contraseña:', error.message));

    res.json({ success: true, message: 'Contraseña actualizada correctamente' });
  } catch (error) {
    console.error('Error en resetPassword:', error);
    res.status(500).json({ success: false, error: 'Error del servidor' });
  }
};

module.exports = { login, register, getProfile, updateProfile, getHistorialFoto, forgotPassword, resetPassword };
