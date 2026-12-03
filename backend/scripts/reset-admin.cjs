// Restablece la contraseña de un administrador (o lo crea si no existe).
//   node scripts/reset-admin.cjs correo@escuela.com nuevaClave123
//   Con Docker: docker compose exec backend node scripts/reset-admin.cjs correo@escuela.com nuevaClave123
require('dotenv').config({ quiet: true });
const pool = require('../config/database.cjs');
const { restablecerAdmin } = require('../services/bootstrap.cjs');

const [, , email, password, nombre] = process.argv;

restablecerAdmin({ email, password, nombre })
  .then((r) => {
    console.log(r.resultado === 'creado'
      ? `Administrador creado: ${email}`
      : `Contraseña restablecida para el administrador ${email}`);
  })
  .catch((e) => { console.error('Error:', e.message); process.exitCode = 1; })
  .finally(() => pool.end());
