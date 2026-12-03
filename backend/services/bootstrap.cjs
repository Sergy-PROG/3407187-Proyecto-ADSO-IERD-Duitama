const bcrypt = require('bcryptjs');
const pool = require('../config/database.cjs');

// Crea el primer administrador a partir de ADMIN_EMAIL / ADMIN_PASSWORD, pero
// SOLO si todavía no existe ningún administrador (no pisa cuentas existentes).
// Devuelve qué pasó para que el arranque lo informe (antes se omitía en silencio).
async function asegurarAdminInicial(env = process.env, db = pool) {
  const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NOMBRE } = env;
  const [filas] = await db.query("SELECT COUNT(*) AS n FROM usuario WHERE rol = 'administrador'");
  const n = Number(filas[0].n);
  const configurado = Boolean(ADMIN_EMAIL && ADMIN_PASSWORD);

  if (n > 0) return { resultado: 'omitido', administradores: n, configurado };
  if (!configurado) return { resultado: 'sin_config' };

  const [existente] = await db.query('SELECT rol FROM usuario WHERE email = ?', [ADMIN_EMAIL]);
  if (existente.length) return { resultado: 'correo_ocupado', rol: existente[0].rol };

  await db.query(
    "INSERT INTO usuario (nombre, email, contrasena, rol, sexo) VALUES (?, ?, ?, 'administrador', 'masculino')",
    [ADMIN_NOMBRE || 'Administrador', ADMIN_EMAIL, await bcrypt.hash(ADMIN_PASSWORD, 10)]);
  return { resultado: 'creado', email: ADMIN_EMAIL };
}

// Para cuando no recuerdas la clave: fija la contraseña de un administrador
// (o lo crea si no existe). Solo se ejecuta con acceso al servidor.
async function restablecerAdmin({ email, password, nombre = 'Administrador', sexo = 'masculino' }, db = pool) {
  if (!email || !password) throw new Error('Indica el correo y la nueva contraseña');
  if (String(password).length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres');

  const [filas] = await db.query('SELECT id, rol FROM usuario WHERE email = ?', [email]);
  const hash = await bcrypt.hash(password, 10);

  if (filas.length) {
    if (filas[0].rol !== 'administrador') {
      throw new Error(`El correo ${email} pertenece a un usuario con rol "${filas[0].rol}", no a un administrador`);
    }
    await db.query(
      "UPDATE usuario SET contrasena = ?, estado = 'activo', reset_password_token = NULL, reset_password_expires = NULL WHERE id = ?",
      [hash, filas[0].id]);
    return { resultado: 'actualizado' };
  }
  await db.query(
    "INSERT INTO usuario (nombre, email, contrasena, rol, sexo) VALUES (?, ?, ?, 'administrador', ?)",
    [nombre, email, hash, sexo]);
  return { resultado: 'creado' };
}

module.exports = { asegurarAdminInicial, restablecerAdmin };
