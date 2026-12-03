const { pool, limpiarTodo, crearUsuario } = require('./helpers.cjs');
const request = require('supertest');
const app = require('../app.cjs');
const { asegurarAdminInicial, restablecerAdmin } = require('../services/bootstrap.cjs');

const login = (email, password) => request(app).post('/api/auth/login').send({ email, password });
const env = { ADMIN_EMAIL: 'admin@escuela.com', ADMIN_PASSWORD: 'PAPAIAS99', ADMIN_NOMBRE: 'Administrador' };

beforeEach(async () => { await limpiarTodo(); });
afterAll(async () => { await pool.end(); });

describe('Administrador inicial (ADMIN_EMAIL / ADMIN_PASSWORD)', () => {
  test('sin administradores y con las variables: lo crea y puede iniciar sesión', async () => {
    const r = await asegurarAdminInicial(env);
    expect(r).toEqual({ resultado: 'creado', email: 'admin@escuela.com' });
    const l = await login('admin@escuela.com', 'PAPAIAS99');
    expect(l.status).toBe(200);
    expect(l.body.user.rol).toBe('administrador');
  });

  test('si YA existe un administrador: lo informa, no crea otro y no cambia su clave', async () => {
    await crearUsuario({ nombre: 'Admin Viejo', email: 'viejo@escuela.com', password: 'clave_vieja', rol: 'administrador' });
    const r = await asegurarAdminInicial(env);
    expect(r).toEqual({ resultado: 'omitido', administradores: 1, configurado: true });
    expect((await login('admin@escuela.com', 'PAPAIAS99')).status).toBe(401);   // el síntoma que se veía
    expect((await login('viejo@escuela.com', 'clave_vieja')).status).toBe(200); // el viejo sigue igual
  });

  test('sin administradores y sin variables: avisa que falta configurarlo', async () => {
    expect(await asegurarAdminInicial({})).toEqual({ resultado: 'sin_config' });
  });

  test('si el correo ya es de otro rol, no intenta crearlo (evita el error de duplicado)', async () => {
    await crearUsuario({ nombre: 'Laura', email: 'admin@escuela.com', password: 'laura123', rol: 'acudiente' });
    expect(await asegurarAdminInicial(env)).toEqual({ resultado: 'correo_ocupado', rol: 'acudiente' });
  });
});

describe('Restablecer la clave de un administrador', () => {
  test('cambia la clave de un administrador existente (la vieja deja de servir)', async () => {
    await crearUsuario({ nombre: 'Admin', email: 'admin@escuela.com', password: 'clave_vieja', rol: 'administrador' });
    expect(await restablecerAdmin({ email: 'admin@escuela.com', password: 'PAPAIAS99' })).toEqual({ resultado: 'actualizado' });
    expect((await login('admin@escuela.com', 'PAPAIAS99')).status).toBe(200);
    expect((await login('admin@escuela.com', 'clave_vieja')).status).toBe(401);
  });

  test('reactiva una cuenta de administrador que estaba inactiva', async () => {
    await crearUsuario({ nombre: 'Admin', email: 'admin@escuela.com', password: 'x12345', rol: 'administrador', estado: 'inactivo' });
    await restablecerAdmin({ email: 'admin@escuela.com', password: 'PAPAIAS99' });
    expect((await login('admin@escuela.com', 'PAPAIAS99')).status).toBe(200);
  });

  test('si el correo no existe, crea el administrador (caso: había otro con distinto correo)', async () => {
    await crearUsuario({ nombre: 'Admin Viejo', email: 'viejo@escuela.com', password: 'clave_vieja', rol: 'administrador' });
    expect(await restablecerAdmin({ email: 'admin@escuela.com', password: 'PAPAIAS99' })).toEqual({ resultado: 'creado' });
    expect((await login('admin@escuela.com', 'PAPAIAS99')).status).toBe(200);
  });

  test('no permite tomar el control de una cuenta que no es de administrador', async () => {
    await crearUsuario({ nombre: 'Laura', email: 'laura@test.co', password: 'laura123', rol: 'acudiente' });
    await expect(restablecerAdmin({ email: 'laura@test.co', password: 'nuevaClave1' })).rejects.toThrow(/no a un administrador/);
    expect((await login('laura@test.co', 'laura123')).status).toBe(200);
  });

  test('valida los datos', async () => {
    await expect(restablecerAdmin({ email: '', password: 'abcdef' })).rejects.toThrow();
    await expect(restablecerAdmin({ email: 'a@b.co', password: '123' })).rejects.toThrow(/al menos 6/);
  });
});
