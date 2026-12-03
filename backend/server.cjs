require('dotenv').config({ quiet: true });
const app = require('./app.cjs');
const { marcarVencidos, reconciliarPendientes } = require('./services/pagos.cjs');
const { asegurarAdminInicial } = require('./services/bootstrap.cjs');

const PORT = process.env.PORT || 5000;

if (!process.env.JWT_SECRET) {
  console.error('Falta JWT_SECRET en el entorno (.env). El servidor no puede iniciar sin él.');
  process.exit(1);
}

// En Docker no hay quién ejecute scripts/crear-admin.cjs a mano: con ADMIN_EMAIL
// y ADMIN_PASSWORD se crea el primer administrador al arrancar, siempre que no
// exista ya alguno. Cada caso se informa (antes se omitía en silencio).
async function prepararAdmin() {
  const r = await asegurarAdminInicial();
  if (r.resultado === 'creado') {
    console.log(`Administrador inicial creado: ${r.email}`);
  } else if (r.resultado === 'omitido' && r.configurado) {
    console.warn(`ADMIN_EMAIL/ADMIN_PASSWORD ignorados: ya hay ${r.administradores} administrador(es) en la base. ` +
      'Si no recuerdas su clave: node scripts/reset-admin.cjs <correo> <nueva_clave>');
  } else if (r.resultado === 'sin_config') {
    console.warn('No hay ningún administrador. Define ADMIN_EMAIL y ADMIN_PASSWORD en el .env y reinicia, ' +
      'o ejecuta: node scripts/crear-admin.cjs "Nombre" correo clave masculino');
  } else if (r.resultado === 'correo_ocupado') {
    console.warn(`ADMIN_EMAIL ya pertenece a un usuario con rol "${r.rol}". Usa otro correo para el administrador.`);
  }
}

async function tareasPeriodicas() {
  try {
    const n = await marcarVencidos();
    if (n) console.log(`Pagos marcados como vencidos: ${n}`);
  } catch (error) {
    console.error('Error marcando pagos vencidos:', error.message);
  }
}

app.listen(PORT, async () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
  try {
    await prepararAdmin();
  } catch (error) {
    console.error('No se pudo asegurar el administrador inicial:', error.message);
  }
  await tareasPeriodicas();
  setInterval(tareasPeriodicas, 6 * 60 * 60 * 1000).unref();
  // Cada 10 min: reconcilia pagos "en proceso" con Wompi (no hace nada en modo simulado)
  setInterval(() => reconciliarPendientes()
    .then((n) => { if (n) console.log(`Pagos conciliados con Wompi: ${n}`); })
    .catch((e) => console.error('Error conciliando pagos:', e.message)), 10 * 60 * 1000).unref();
});
