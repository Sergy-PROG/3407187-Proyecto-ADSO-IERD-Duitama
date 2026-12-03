const { pool, limpiarTodo, crearUsuario } = require('./helpers.cjs');
const request = require('supertest');
const app = require('../app.cjs');

const api = (metodo, url, token) => {
  const r = request(app)[metodo](url);
  return token ? r.set('Authorization', `Bearer ${token}`) : r;
};
// Una "foto" con la forma de lo que manda el frontend (data URL base64), de ~30 KB
const fotoChica = () => 'data:image/jpeg;base64,' + 'A'.repeat(40000);
const leer = async () => (await pool.query(
  'SELECT nombre, apodo, telefono, DATE_FORMAT(cumpleanos, "%Y-%m-%d") AS cumpleanos, foto FROM usuario WHERE email = ?', ['laura@test.co']))[0][0];

let token;

beforeAll(async () => {
  await limpiarTodo();
  await crearUsuario({ nombre: 'Laura Gómez', email: 'laura@test.co', password: 'laura123', rol: 'acudiente',
    apodo: 'Lau', telefono: '3001112233', cumpleanos: '1990-05-20', parentesco: 'Madre' });
  token = (await api('post', '/api/auth/login').send({ email: 'laura@test.co', password: 'laura123' })).body.token;
});
afterAll(async () => { await pool.end(); });

describe('Perfil: foto y actualización parcial', () => {
  test('guardar SOLO la foto funciona y no borra el resto del perfil', async () => {
    const r = await api('put', '/api/auth/profile', token).send({ foto: fotoChica() });
    expect(r.status).toBe(200);
    expect(r.body.user.foto).toBe(fotoChica());
    const u = await leer();
    expect(u).toMatchObject({ apodo: 'Lau', telefono: '3001112233', cumpleanos: '1990-05-20', nombre: 'Laura Gómez' });
  });

  test('guardar solo el apodo no toca teléfono, cumpleaños ni foto', async () => {
    const r = await api('put', '/api/auth/profile', token).send({ apodo: 'Laurita' });
    expect(r.status).toBe(200);
    const u = await leer();
    expect(u).toMatchObject({ apodo: 'Laurita', telefono: '3001112233', cumpleanos: '1990-05-20' });
    expect(u.foto).toBe(fotoChica());
  });

  test('lo que llega vacío ("") sí se borra', async () => {
    await api('put', '/api/auth/profile', token).send({ telefono: '' });
    expect((await leer()).telefono).toBeNull();
  });

  test('al cambiar la foto, la anterior pasa al historial', async () => {
    const nueva = 'data:image/png;base64,' + 'B'.repeat(20000);
    expect((await api('put', '/api/auth/profile', token).send({ foto: nueva })).status).toBe(200);
    const h = await api('get', '/api/auth/profile/fotos', token);
    expect(h.body).toHaveLength(1);
    expect(h.body[0].foto_url).toBe(fotoChica());
    expect((await leer()).foto).toBe(nueva);
  });

  test('se puede quitar la foto', async () => {
    expect((await api('put', '/api/auth/profile', token).send({ foto: '' })).status).toBe(200);
    expect((await leer()).foto).toBeNull();
  });

  test('un enlace http(s) también es una foto válida', async () => {
    expect((await api('put', '/api/auth/profile', token).send({ foto: 'https://ejemplo.co/yo.jpg' })).status).toBe(200);
  });

  test('una imagen demasiado grande se rechaza con un mensaje claro (no con error 500)', async () => {
    const r = await api('put', '/api/auth/profile', token).send({ foto: 'data:image/jpeg;base64,' + 'A'.repeat(400000) });
    expect(r.status).toBe(413);
    expect(r.body.error).toContain('demasiado grande');
    expect((await leer()).foto).toBe('https://ejemplo.co/yo.jpg'); // no se alteró
  });

  test('un cuerpo mayor al límite del servidor responde 413 claro', async () => {
    const r = await api('put', '/api/auth/profile', token).send({ foto: 'data:image/jpeg;base64,' + 'A'.repeat(4000000) });
    expect(r.status).toBe(413);
    expect(r.body.error).toContain('demasiado grande');
  });

  test('algo que no es una imagen se rechaza', async () => {
    const r = await api('put', '/api/auth/profile', token).send({ foto: 'data:text/html;base64,PHNjcmlwdD4=' });
    expect(r.status).toBe(400);
    expect(r.body.error).toContain('JPG, PNG o WebP');
  });

  test('validaciones: nombre vacío, fecha inválida y petición sin cambios', async () => {
    expect((await api('put', '/api/auth/profile', token).send({ nombre: '  ' })).status).toBe(400);
    expect((await api('put', '/api/auth/profile', token).send({ cumpleanos: '31/02/2020' })).status).toBe(400);
    expect((await api('put', '/api/auth/profile', token).send({})).status).toBe(400);
  });

  test('hay que estar autenticado', async () => {
    expect((await api('put', '/api/auth/profile').send({ apodo: 'x' })).status).toBe(401);
  });
});
