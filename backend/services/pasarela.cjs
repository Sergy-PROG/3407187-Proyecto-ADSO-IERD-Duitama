const crypto = require('crypto');
const { HttpError } = require('../utils/http.cjs');

// Pasarela de pagos. Dos modos (PASARELA_MODO):
//  * 'simulado' (por defecto): NO mueve dinero. Lleva a una pantalla propia
//     donde se aprueba o rechaza el pago; sirve para desarrollo y demos.
//  * 'wompi': checkout alojado de Wompi (Colombia). El dinero y los datos de
//     tarjeta/cuenta los maneja Wompi; este sistema nunca los toca.
const config = () => ({
  modo: process.env.PASARELA_MODO === 'wompi' ? 'wompi' : 'simulado',
  publicKey: process.env.WOMPI_PUBLIC_KEY || '',
  integritySecret: process.env.WOMPI_INTEGRITY_SECRET || '',
  eventsSecret: process.env.WOMPI_EVENTS_SECRET || '',
  entorno: process.env.WOMPI_ENV === 'production' ? 'production' : 'sandbox',
  frontendUrl: (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '')
});

const sha256 = (texto) => crypto.createHash('sha256').update(texto).digest('hex');
const montoACentavos = (monto) => Math.round(Number(monto) * 100);

const nombrePasarela = () => (config().modo === 'wompi' ? 'wompi' : 'simulada');

function validarConfiguracion() {
  const c = config();
  if (c.modo === 'wompi' && (!c.publicKey || !c.integritySecret)) {
    throw new HttpError(503, 'La pasarela de pagos no está configurada (faltan las llaves de Wompi).');
  }
}

// Firma de integridad del checkout: SHA256(referencia + centavos + moneda + secreto).
// Verificada contra el ejemplo de la documentación de Wompi (ver test/pasarela.test.cjs).
function firmaIntegridad({ referencia, centavos, moneda = 'COP', secreto }) {
  return sha256(`${referencia}${centavos}${moneda}${secreto}`);
}

function crearCheckout({ referencia, monto, email }) {
  const c = config();
  if (c.modo === 'simulado') {
    return {
      pasarela: 'simulada',
      checkout_url: `${c.frontendUrl}/pago-simulado?ref=${encodeURIComponent(referencia)}`
    };
  }
  const centavos = montoACentavos(monto);
  const params = {
    'public-key': c.publicKey,
    currency: 'COP',
    'amount-in-cents': String(centavos),
    reference: referencia,
    'signature:integrity': firmaIntegridad({ referencia, centavos, secreto: c.integritySecret }),
    'redirect-url': `${c.frontendUrl}/pago/resultado?ref=${encodeURIComponent(referencia)}`
  };
  if (email) params['customer-data:email'] = email;
  const query = Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  return { pasarela: 'wompi', checkout_url: `https://checkout.wompi.co/p/?${query}` };
}

// Checksum de un evento (webhook): SHA256 de los valores listados en
// signature.properties (en ese orden, tomados de `data`) + timestamp + secreto.
// NOTA: implementado según la documentación; no se pudo contrastar con un
// vector oficial (a diferencia de firmaIntegridad). Probar en el sandbox.
function checksumEvento(evento, secreto) {
  const propiedades = evento?.signature?.properties || [];
  const valores = propiedades.map((ruta) =>
    ruta.split('.').reduce((o, k) => (o == null ? undefined : o[k]), evento.data)
  );
  return sha256(`${valores.join('')}${evento.timestamp}${secreto}`);
}

function verificarEvento(evento) {
  const { eventsSecret } = config();
  const recibido = String(evento?.signature?.checksum || '');
  if (!eventsSecret || !recibido) return false;
  const esperado = checksumEvento(evento, eventsSecret);
  const a = Buffer.from(esperado.toLowerCase());
  const b = Buffer.from(recibido.toLowerCase());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function mapearEstado(status) {
  switch (String(status || '').toUpperCase()) {
    case 'APPROVED': return 'aprobada';
    case 'DECLINED': return 'rechazada';
    case 'VOIDED': return 'anulada';
    case 'ERROR': return 'error';
    default: return 'pendiente';
  }
}

// Consulta directa a Wompi (no depende del webhook ni de lo que mande el navegador).
async function consultarTransaccion(idTransaccion) {
  const c = config();
  if (c.modo !== 'wompi') return null;
  // WOMPI_API_BASE permite apuntar a otro servidor (por ejemplo, un Wompi simulado en las pruebas)
  const base = process.env.WOMPI_API_BASE
    || (c.entorno === 'production' ? 'https://production.wompi.co/v1' : 'https://sandbox.wompi.co/v1');
  const respuesta = await fetch(`${base}/transactions/${encodeURIComponent(idTransaccion)}`, { signal: AbortSignal.timeout(8000) });
  if (!respuesta.ok) throw new Error(`Wompi respondió ${respuesta.status}`);
  const json = await respuesta.json();
  return json.data || null;
}

module.exports = {
  config, nombrePasarela, validarConfiguracion, firmaIntegridad, crearCheckout,
  checksumEvento, verificarEvento, mapearEstado, consultarTransaccion, montoACentavos
};
