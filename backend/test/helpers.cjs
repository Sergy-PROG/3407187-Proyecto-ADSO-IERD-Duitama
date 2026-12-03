// Utilidades compartidas por las pruebas de integración.
// ¡Estas pruebas BORRAN los datos de la base! Solo corren si DB_NAME termina en
// "_test" o si es CI (GitHub Actions define CI=true).
process.env.DB_NAME = process.env.DB_NAME || 'escuela_futbol_test';
if (!/_test$/.test(process.env.DB_NAME) && process.env.CI !== 'true') {
  throw new Error(`Por seguridad no se corren las pruebas contra "${process.env.DB_NAME}" (usa una base que termine en _test).`);
}
process.env.JWT_SECRET = process.env.JWT_SECRET || 'secreto-de-pruebas';

const bcrypt = require('bcryptjs');
const pool = require('../config/database.cjs');

async function limpiarTodo() {
  const conn = await pool.getConnection();
  try {
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const t of ['transaccion_pago', 'pago', 'detalle_asistencia', 'asistencia', 'nota', 'observacion', 'inscripcion',
      'estudiante_acudiente', 'horario_excepcion', 'horario', 'campo', 'curso', 'categoria', 'profesor_especialidad',
      'recurso_publicacion', 'publicacion', 'historial_foto', 'sancion', 'usuario']) {
      await conn.query(`TRUNCATE TABLE ${t}`);
    }
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    // Las normas sembradas (N-01..N-12) vuelven a su estado original; se borran las que creó alguna prueba
    await conn.query("DELETE FROM norma WHERE codigo NOT REGEXP '^N-(0[1-9]|1[0-2])$'");
    await conn.query('UPDATE norma SET activa = TRUE');
  } finally { conn.release(); }
}

async function crearUsuario({ nombre, email, password, rol, ...extra }) {
  const cols = { nombre, email, contrasena: await bcrypt.hash(password, 10), rol, sexo: 'masculino', ...extra };
  const claves = Object.keys(cols);
  await pool.query(`INSERT INTO usuario (${claves.join(', ')}) VALUES (${claves.map(() => '?').join(', ')})`, Object.values(cols));
}

module.exports = { pool, limpiarTodo, crearUsuario };
