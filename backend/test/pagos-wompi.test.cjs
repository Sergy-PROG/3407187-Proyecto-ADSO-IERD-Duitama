// Prueba la parte de ESTE sistema en el cobro con Wompi, contra un Wompi simulado
// (un servidor HTTP local que responde con la misma forma que la API de Wompi).
// No prueba a Wompi: eso solo se puede hacer con el sandbox real.
const http = require('http');
process.env.PASARELA_MODO = 'wompi';
process.env.WOMPI_PUBLIC_KEY = 'pub_test_PRUEBA';
process.env.WOMPI_INTEGRITY_SECRET = 'test_integrity_PRUEBA';
process.env.WOMPI_EVENTS_SECRET = 'test_events_PRUEBA';
process.env.FRONTEND_URL = 'http://localhost:5173';
process.env.PAGO_MONTO_MINIMO = '5000';

const { pool, limpiarTodo, crearUsuario } = require('./helpers.cjs');
const request = require('supertest');
const app = require('../app.cjs');
const { reconciliarPendientes } = require('../services/pagos.cjs');

const api = (metodo, url, token) => { const r = request(app)[metodo](url); return token ? r.set('Authorization', `Bearer ${token}`) : r; };

let wompi, puerto, token, pagoId;
const respuestas = {}; // id de transacción Wompi -> { status, body }
const wompiTx = (id, referencia, status, centavos) => ({ data: { id, reference: referencia, status, amount_in_cents: centavos, payment_method_type: 'CARD' } });

const saldo = async () => {
  const [[p]] = await pool.query('SELECT pagado, falta, estado FROM vista_saldo_pago WHERE pago_id = ?', [pagoId]);
  return { pagado: Number(p.pagado), falta: Number(p.falta), estado: p.estado };
};
const nuevoCheckout = async (monto) => {
  const r = await api('post', `/api/pagos/${pagoId}/checkout`, token).send({ monto });
  expect(r.status).toBe(201);
  return r.body;
};

beforeAll(async () => {
  wompi = http.createServer((req, res) => {
    const id = decodeURIComponent(req.url.split('/transactions/')[1] || '');
    const r = respuestas[id];
    if (!r) { res.writeHead(404, { 'Content-Type': 'application/json' }); return res.end('{}'); }
    res.writeHead(r.status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(r.body));
  });
  await new Promise((ok) => wompi.listen(0, '127.0.0.1', ok));
  puerto = wompi.address().port;
  process.env.WOMPI_API_BASE = `http://127.0.0.1:${puerto}`;

  await limpiarTodo();
  await crearUsuario({ nombre: 'Laura', email: 'laura@test.co', password: 'laura123', rol: 'acudiente', parentesco: 'Madre' });
  await crearUsuario({ nombre: 'Santiago', email: 'santi@estudiante.escuelafutbol.local', password: 'x1234567', rol: 'estudiante', documento: '1001234567' });
  await pool.query("INSERT INTO categoria (nombre, edad_minima, edad_maxima) VALUES ('Prejuvenil', 13, 15)");
  await pool.query("INSERT INTO curso (categoria_id, nombre_grupo, cupo_maximo) VALUES (1, '101', 5)");
  const [[lau]] = await pool.query("SELECT id FROM usuario WHERE email = 'laura@test.co'");
  const [[san]] = await pool.query("SELECT id FROM usuario WHERE documento = '1001234567'");
  await pool.query('INSERT INTO estudiante_acudiente (acudiente_id, estudiante_id, activo, principal) VALUES (?, ?, TRUE, TRUE)', [lau.id, san.id]);
  await pool.query("INSERT INTO inscripcion (estudiante_id, curso_id, estado) VALUES (?, 1, 'pendiente')", [san.id]);
  const [r] = await pool.query('INSERT INTO pago (inscripcion_id, tipo_pago_id, monto) VALUES (1, 1, 80000)');
  pagoId = r.insertId;
  token = (await api('post', '/api/auth/login').send({ email: 'laura@test.co', password: 'laura123' })).body.token;
});
afterAll(async () => { await new Promise((ok) => wompi.close(ok)); await pool.end(); });

describe('Cobro con Wompi (contra un Wompi simulado)', () => {
  test('el checkout lleva a Wompi con monto en centavos, referencia propia y firma de integridad', async () => {
    const c = await nuevoCheckout(30000);
    expect(c.pasarela).toBe('wompi');
    expect(c.checkout_url).toContain('https://checkout.wompi.co/p/?');
    expect(c.checkout_url).toContain('amount-in-cents=3000000');
    expect(c.checkout_url).toContain(`reference=${c.referencia}`);
    expect(c.checkout_url).toContain('signature:integrity=');
    expect(c.checkout_url).toContain(encodeURIComponent(`http://localhost:5173/pago/resultado?ref=${c.referencia}`));
    expect((await saldo()).pagado).toBe(0); // todavía no se acredita nada
  });

  test('al volver del checkout, consulta a Wompi y acredita SOLO si lo aprobó (y una sola vez)', async () => {
    const c = await nuevoCheckout(30000);
    respuestas['W-1'] = { status: 200, body: wompiTx('W-1', c.referencia, 'APPROVED', 3000000) };
    const r = await api('post', '/api/pagos/confirmar', token).send({ referencia: c.referencia, id: 'W-1' });
    expect(r.body.estado).toBe('aprobada');
    expect(await saldo()).toMatchObject({ pagado: 30000, falta: 50000 });

    await api('post', '/api/pagos/confirmar', token).send({ referencia: c.referencia, id: 'W-1' }); // repetir no suma de nuevo
    expect((await saldo()).pagado).toBe(30000);
  });

  test('un pago rechazado por Wompi no acredita nada', async () => {
    const c = await nuevoCheckout(20000);
    respuestas['W-2'] = { status: 200, body: wompiTx('W-2', c.referencia, 'DECLINED', 2000000) };
    const r = await api('post', '/api/pagos/confirmar', token).send({ referencia: c.referencia, id: 'W-2' });
    expect(r.body.estado).toBe('rechazada');
    expect((await saldo()).pagado).toBe(30000);
  });

  test('si el id de Wompi corresponde a OTRA referencia, se ignora (no se puede acreditar un pago ajeno)', async () => {
    const c = await nuevoCheckout(20000);
    respuestas['W-3'] = { status: 200, body: wompiTx('W-3', 'ESC-OTRA-REFERENCIA', 'APPROVED', 2000000) };
    const r = await api('post', '/api/pagos/confirmar', token).send({ referencia: c.referencia, id: 'W-3' });
    expect(r.body.estado).toBe('pendiente');
    expect((await saldo()).pagado).toBe(30000);
  });

  test('si Wompi dice que se pagó un monto distinto al solicitado, queda en error y NO se acredita', async () => {
    const c = await nuevoCheckout(20000);
    respuestas['W-4'] = { status: 200, body: wompiTx('W-4', c.referencia, 'APPROVED', 500000) }; // $5.000 en vez de $20.000
    const r = await api('post', '/api/pagos/confirmar', token).send({ referencia: c.referencia, id: 'W-4' });
    expect(r.body.estado).toBe('error');
    expect((await saldo()).pagado).toBe(30000);
  });

  test('si Wompi falla (500) o no responde, el usuario NO ve un error: el pago queda en proceso', async () => {
    const aviso = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const c = await nuevoCheckout(20000);
      respuestas['W-5'] = { status: 500, body: { error: 'boom' } };
      const r1 = await api('post', '/api/pagos/confirmar', token).send({ referencia: c.referencia, id: 'W-5' });
      expect(r1.status).toBe(200);
      expect(r1.body.estado).toBe('pendiente');

      const base = process.env.WOMPI_API_BASE;
      process.env.WOMPI_API_BASE = 'http://127.0.0.1:1'; // nadie escucha
      const r2 = await api('post', '/api/pagos/confirmar', token).send({ referencia: c.referencia, id: 'W-5' });
      process.env.WOMPI_API_BASE = base;
      expect(r2.status).toBe(200);
      expect(r2.body.estado).toBe('pendiente');
    } finally { aviso.mockRestore(); }
  });

  test('conciliación: recupera un pago aprobado cuyo aviso nunca llegó', async () => {
    const c = await nuevoCheckout(20000);
    await pool.query("UPDATE transaccion_pago SET pasarela_transaccion_id = 'W-6' WHERE referencia = ?", [c.referencia]);
    respuestas['W-6'] = { status: 200, body: wompiTx('W-6', c.referencia, 'APPROVED', 2000000) };

    expect(await reconciliarPendientes()).toBeGreaterThanOrEqual(1);
    expect((await api('get', `/api/pagos/transaccion/${c.referencia}`, token)).body.estado).toBe('aprobada');
    expect((await saldo()).pagado).toBe(50000);
  });

  test('conciliación: en modo simulado no consulta a nadie', async () => {
    process.env.PASARELA_MODO = 'simulado';
    try { expect(await reconciliarPendientes()).toBe(0); } finally { process.env.PASARELA_MODO = 'wompi'; }
  });

  test('el webhook de Wompi también acredita (con firma válida)', async () => {
    const pasarela = require('../services/pasarela.cjs');
    const c = await nuevoCheckout(10000);
    const evento = {
      event: 'transaction.updated',
      data: { transaction: { id: 'W-7', status: 'APPROVED', amount_in_cents: 1000000, reference: c.referencia, payment_method_type: 'NEQUI' } },
      timestamp: 1700000000,
      signature: { properties: ['transaction.id', 'transaction.status', 'transaction.amount_in_cents'], checksum: '' }
    };
    evento.signature.checksum = pasarela.checksumEvento(evento, process.env.WOMPI_EVENTS_SECRET).toUpperCase();
    const w = await api('post', '/api/pagos/webhook/wompi').send(evento);
    expect(w.body.estado).toBe('aprobada');
    expect((await saldo()).pagado).toBe(60000);
  });
});
