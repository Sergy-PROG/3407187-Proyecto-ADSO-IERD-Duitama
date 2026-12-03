// Crea un usuario administrador desde la terminal.
//   node scripts/crear-admin.cjs "Nombre Apellido" correo@escuela.com miPassword123 masculino
require('dotenv').config({ quiet: true });
const bcrypt = require('bcryptjs');
const pool = require('../config/database.cjs');

async function main() {
  const [, , nombre = 'Administrador', email = 'admin@escuelafutbol.com', password = 'admin123', sexo = 'masculino'] = process.argv;
  const [existe] = await pool.query('SELECT id FROM usuario WHERE email = ?', [email]);
  if (existe.length) {
    console.log(`Ya existe una cuenta con el correo ${email}. No se creó nada.\nSi no recuerdas su clave: node scripts/reset-admin.cjs ${email} <nueva_clave>`);
    return;
  }
  await pool.query(
    "INSERT INTO usuario (nombre, email, contrasena, rol, sexo) VALUES (?, ?, ?, 'administrador', ?)",
    [nombre, email, await bcrypt.hash(password, 10), sexo]);
  console.log(`Administrador creado: ${email} / ${password}  (cambia la contraseña al entrar)`);
}

main().then(() => pool.end()).catch((e) => { console.error('Error:', e.message); process.exit(1); });
