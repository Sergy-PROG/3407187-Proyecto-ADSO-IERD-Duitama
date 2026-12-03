const bcrypt = require('bcryptjs');
const { HttpError } = require('../utils/http.cjs');
const { calcularEdad, esFechaISO } = require('../utils/helpers.cjs');
const { POLITICAS_VERSION } = require('../config/politicas.cjs');

const DOMINIO_ESTUDIANTE = 'estudiante.escuelafutbol.local';

function validarDatosEstudiante({ nombre, documento, sexo, cumpleanos }) {
  if (!nombre || !documento || !sexo) throw new HttpError(400, 'Nombre, documento y sexo son obligatorios');
  if (!/^[A-Za-z0-9.-]{5,20}$/.test(String(documento))) throw new HttpError(400, 'El documento debe tener entre 5 y 20 caracteres (letras, números, punto o guion)');
  if (!['masculino', 'femenino'].includes(sexo)) throw new HttpError(400, 'El sexo no es válido');
  if (cumpleanos) {
    if (!esFechaISO(cumpleanos)) throw new HttpError(400, 'La fecha de nacimiento no es válida');
    const edad = calcularEdad(cumpleanos);
    if (edad === null || edad < 0 || edad > 100) throw new HttpError(400, 'La fecha de nacimiento no es válida');
  }
}

// Cada estudiante es un `usuario` (rol 'estudiante'). Como el correo es único
// por cuenta, se le genera uno interno a partir de su documento, y su
// contraseña inicial es su documento (puede entrar solo cuando pague).
async function crearUsuarioEstudiante(conn, { nombre, documento, sexo, cumpleanos, eps, email, password, autorizado = false }) {
  const [dup] = await conn.query('SELECT id FROM usuario WHERE documento = ?', [documento]);
  if (dup.length) throw new HttpError(409, 'Ya existe un estudiante registrado con ese documento. Pide al administrador que te vincule.');
  const correo = email || `${documento}@${DOMINIO_ESTUDIANTE}`;
  const [dupMail] = await conn.query('SELECT id FROM usuario WHERE email = ?', [correo]);
  if (dupMail.length) throw new HttpError(409, 'Ya existe una cuenta con ese correo');
  const [r] = await conn.query(
    `INSERT INTO usuario (documento, nombre, email, contrasena, rol, cumpleanos, sexo, eps, politicas_version, politicas_aceptadas_at)
     VALUES (?, ?, ?, ?, 'estudiante', ?, ?, ?, ?, ${autorizado ? 'NOW()' : 'NULL'})`,
    [documento, nombre, correo, await bcrypt.hash(password || String(documento), 10), cumpleanos || null, sexo, eps || null,
      autorizado ? POLITICAS_VERSION : null]);
  return r.insertId;
}

async function inscribir(conn, estudianteId, cursoId, estado) {
  const [r] = await conn.query(
    'INSERT INTO inscripcion (estudiante_id, curso_id, estado, fecha_inicio) VALUES (?, ?, ?, CURRENT_DATE)',
    [estudianteId, cursoId, estado]);
  return r.insertId;
}

async function cursoConCategoria(conn, cursoId) {
  const [rows] = await conn.query(
    `SELECT c.curso_id, c.nombre_grupo, c.profesor_id, cat.nombre AS categoria_nombre, cat.edad_minima, cat.edad_maxima
     FROM curso c JOIN categoria cat ON cat.categoria_id = c.categoria_id WHERE c.curso_id = ?`, [cursoId]);
  if (!rows.length) throw new HttpError(400, 'El curso seleccionado no existe');
  return rows[0];
}

function validarEdadParaCurso(cumpleanos, curso) {
  const edad = calcularEdad(cumpleanos);
  if (edad < curso.edad_minima || edad > curso.edad_maxima) {
    throw new HttpError(400, `La edad (${edad} años) no corresponde a la categoría ${curso.categoria_nombre} (${curso.edad_minima}-${curso.edad_maxima} años)`);
  }
}

module.exports = { validarDatosEstudiante, crearUsuarioEstudiante, inscribir, cursoConCategoria, validarEdadParaCurso };
