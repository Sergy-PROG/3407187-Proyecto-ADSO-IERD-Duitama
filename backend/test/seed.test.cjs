const { pool, limpiarTodo } = require('./helpers.cjs');
const request = require('supertest');
const app = require('../app.cjs');
const { sembrar, CLAVE } = require('../scripts/seed-demo.cjs');

const login = (email, password) => request(app).post('/api/auth/login').send({ email, password });
const con = (token) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => { await limpiarTodo(); });
afterAll(async () => { await pool.end(); });

describe('Datos de demostración (para las capturas del manual y la sustentación)', () => {
  test('se siembran una vez y el segundo intento no duplica nada', async () => {
    const r = await sembrar();
    expect(r.ya).toBe(false);
    expect(r.credenciales.length).toBeGreaterThanOrEqual(7);
    expect((await sembrar()).ya).toBe(true);
    const [[{ n }]] = await pool.query("SELECT COUNT(*) AS n FROM usuario WHERE email = 'acudiente.demo@escuela.com'");
    expect(n).toBe(1);
  });

  test('el acudiente ve sus 3 hijos en 3 estados distintos', async () => {
    const token = (await login('acudiente.demo@escuela.com', CLAVE)).body.token;
    const hijos = (await request(app).get('/api/acudientes/hijos').set(con(token))).body;
    const por = Object.fromEntries(hijos.map((h) => [h.estudiante_nombre, h]));
    expect(hijos).toHaveLength(3);
    expect(por['Santiago Pérez'].acceso).toMatchObject({ activo: false, situacion: 'PENDIENTE_INSCRIPCION' });
    expect(por['Valentina Pérez'].acceso.mensaje).toContain('se han pagado $30.000; faltan $50.000');
    expect(por['Mateo Pérez'].acceso.activo).toBe(true);
  });

  test('la familia en mora queda suspendida y el usuario sancionado no puede entrar', async () => {
    const mora = (await login('acudiente2.demo@escuela.com', CLAVE)).body.token;
    const hijos = (await request(app).get('/api/acudientes/hijos').set(con(mora))).body;
    expect(hijos[0].acceso).toMatchObject({ activo: false, situacion: 'MORA' });

    const susp = await login('suspendido.demo@escuela.com', CLAVE);
    expect(susp.status).toBe(403);
    expect(susp.body.code).toBe('CUENTA_SUSPENDIDA');
    expect(susp.body.error).toContain('N-02');
  });

  test('el estudiante activo entra y ve sus notas; el bloqueado por pago no', async () => {
    const mateo = await login('1000000003@estudiante.escuelafutbol.local', '1000000003');
    expect(mateo.status).toBe(200);
    const notas = (await request(app).get(`/api/notas/estudiante/${mateo.body.user.id}`).set(con(mateo.body.token))).body;
    expect(notas.length).toBe(2);
    const santi = await login('1000000001@estudiante.escuelafutbol.local', '1000000001');
    expect(santi.status).toBe(403);
    expect(santi.body.code).toBe('ACCESO_BLOQUEADO');
  });
});
