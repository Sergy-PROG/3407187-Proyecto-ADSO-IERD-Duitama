const crypto = require('crypto');

process.env.WOMPI_PUBLIC_KEY = 'pub_test_ABC';
process.env.WOMPI_INTEGRITY_SECRET = 'test_integrity_secret';
process.env.WOMPI_EVENTS_SECRET = 'test_events_secret';
process.env.FRONTEND_URL = 'http://localhost:5173';

const pasarela = require('../services/pasarela.cjs');

const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');

describe('Firma de integridad del checkout (Wompi)', () => {
  test('coincide con el ejemplo oficial de la documentación de Wompi', () => {
    const firma = pasarela.firmaIntegridad({
      referencia: 'sk8-438k4-xmxm392-sn2m',
      centavos: 2490000,
      moneda: 'COP',
      secreto: 'prod_integrity_Z5mMke9x0k8gpErbDqwrJXMqsI6SFli6'
    });
    expect(firma).toBe('37c8407747e595535433ef8f6a811d853cd943046624a0ec04662b17bbf33bf5');
  });
});

describe('URL del checkout', () => {
  afterEach(() => { delete process.env.PASARELA_MODO; });

  test('modo wompi: monto en centavos, referencia y firma firmados', () => {
    process.env.PASARELA_MODO = 'wompi';
    const { checkout_url, pasarela: nombre } = pasarela.crearCheckout({ referencia: 'ESC-1', monto: 80000, email: 'a@b.co' });
    expect(nombre).toBe('wompi');
    expect(checkout_url).toContain('https://checkout.wompi.co/p/?');
    expect(checkout_url).toContain('amount-in-cents=8000000');
    expect(checkout_url).toContain('currency=COP');
    expect(checkout_url).toContain('reference=ESC-1');
    expect(checkout_url).toContain(`signature:integrity=${sha256('ESC-18000000COPtest_integrity_secret')}`);
    expect(checkout_url).toContain('redirect-url=' + encodeURIComponent('http://localhost:5173/pago/resultado?ref=ESC-1'));
  });

  test('modo simulado: apunta a la pantalla local, sin llaves', () => {
    process.env.PASARELA_MODO = 'simulado';
    const { checkout_url, pasarela: nombre } = pasarela.crearCheckout({ referencia: 'ESC-2', monto: 5000 });
    expect(nombre).toBe('simulada');
    expect(checkout_url).toBe('http://localhost:5173/pago-simulado?ref=ESC-2');
  });

  test('modo wompi sin llaves: rechaza con 503 en vez de generar un cobro roto', () => {
    process.env.PASARELA_MODO = 'wompi';
    const antes = process.env.WOMPI_PUBLIC_KEY;
    process.env.WOMPI_PUBLIC_KEY = '';
    expect(() => pasarela.validarConfiguracion()).toThrow(/no está configurada/);
    process.env.WOMPI_PUBLIC_KEY = antes;
  });
});

describe('Webhook: checksum del evento', () => {
  const evento = () => ({
    event: 'transaction.updated',
    data: { transaction: { id: 'T-1', status: 'APPROVED', amount_in_cents: 8000000, reference: 'ESC-1' } },
    timestamp: 1700000000,
    signature: { properties: ['transaction.id', 'transaction.status', 'transaction.amount_in_cents'], checksum: '' }
  });

  test('sigue la regla documentada: valores en orden + timestamp + secreto', () => {
    const e = evento();
    expect(pasarela.checksumEvento(e, 'test_events_secret'))
      .toBe(sha256('T-1' + 'APPROVED' + '8000000' + '1700000000' + 'test_events_secret'));
  });

  test('acepta un evento bien firmado', () => {
    const e = evento();
    e.signature.checksum = pasarela.checksumEvento(e, 'test_events_secret').toUpperCase(); // Wompi lo envía en mayúsculas
    expect(pasarela.verificarEvento(e)).toBe(true);
  });

  test('rechaza un evento alterado (monto o estado cambiados)', () => {
    const e = evento();
    e.signature.checksum = pasarela.checksumEvento(e, 'test_events_secret');
    e.data.transaction.amount_in_cents = 100;
    expect(pasarela.verificarEvento(e)).toBe(false);
  });

  test('rechaza un evento sin checksum o firmado con otro secreto', () => {
    const e = evento();
    expect(pasarela.verificarEvento(e)).toBe(false);
    e.signature.checksum = pasarela.checksumEvento(e, 'otro_secreto');
    expect(pasarela.verificarEvento(e)).toBe(false);
  });
});

test('estados de Wompi se traducen a los del sistema', () => {
  expect(pasarela.mapearEstado('APPROVED')).toBe('aprobada');
  expect(pasarela.mapearEstado('DECLINED')).toBe('rechazada');
  expect(pasarela.mapearEstado('VOIDED')).toBe('anulada');
  expect(pasarela.mapearEstado('ERROR')).toBe('error');
  expect(pasarela.mapearEstado('PENDING')).toBe('pendiente');
  expect(pasarela.mapearEstado(undefined)).toBe('pendiente');
});
