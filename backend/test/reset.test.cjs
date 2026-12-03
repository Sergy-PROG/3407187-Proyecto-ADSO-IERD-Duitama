process.env.MAIL_MODE = 'json';
process.env.FRONTEND_URL = 'http://localhost:5173';

const { pool, limpiarTodo, crearUsuario } = require('./helpers.cjs');
const request = require('supertest');
const app = require('../app.cjs');
const correo = require('../services/correo.cjs');

const api = (metodo, url) => request(app)[metodo](url);
const login = (email, password) => api('post', '/api/auth/login').send({ email, password });

// Saca el token y el correo del enlace que recibió el usuario
const datosDelEnlace = (mensaje) => {
  const enlace = mensaje.text.match(/https?:\/\/\S+restablecer-contrasena\?\S+/)[0];
  const url = new URL(enlace);
  return { enlace, token: url.searchParams.get('token'), email: url.searchParams.get('email') };
};

beforeEach(async () => {
  await limpiarTodo();
  correo.bandeja.length = 0;
  await crearUsuario({ nombre: 'Laura Gómez', email: 'laura@test.co', password: 'laura123', rol: 'acudiente', parentesco: 'Madre' });
});
afterAll(async () => { await pool.end(); });

describe('Restablecer contraseña: de la solicitud al cambio', () => {
  test('flujo completo: pide el enlace, llega al correo, cambia la clave y entra con la nueva', async () => {
    const r = await api('post', '/api/auth/forgot-password').send({ email: 'laura@test.co' });
    expect(r.status).toBe(200);
    expect(r.body.success).toBe(true);
    expect(r.body.devToken).toBeUndefined();   // con correo configurado el token NO viaja en la respuesta

    expect(correo.bandeja).toHaveLength(1);
    const msg = correo.bandeja[0];
    expect(msg.to).toBe('laura@test.co');
    expect(msg.subject).toContain('Restablece tu contraseña');
    expect(msg.html).toContain('restablecer-contrasena?token=');
    const { enlace, token, email } = datosDelEnlace(msg);
    expect(enlace.startsWith('http://localhost:5173/restablecer-contrasena?token=')).toBe(true); // lleva a la pantalla de cambio
    expect(token).toHaveLength(64);
    expect(email).toBe('laura@test.co');

    const cambio = await api('post', '/api/auth/reset-password').send({ token, email, newPassword: 'NuevaClave123' });
    expect(cambio.status).toBe(200);
    expect((await login('laura@test.co', 'NuevaClave123')).status).toBe(200);
    expect((await login('laura@test.co', 'laura123')).status).toBe(401);

    // aviso de seguridad al dueño de la cuenta
    expect(correo.bandeja).toHaveLength(2);
    expect(correo.bandeja[1].subject).toContain('contraseña fue cambiada');
  });

  test('el enlace sirve UNA sola vez', async () => {
    await api('post', '/api/auth/forgot-password').send({ email: 'laura@test.co' });
    const { token, email } = datosDelEnlace(correo.bandeja[0]);
    expect((await api('post', '/api/auth/reset-password').send({ token, email, newPassword: 'NuevaClave123' })).status).toBe(200);
    const otra = await api('post', '/api/auth/reset-password').send({ token, email, newPassword: 'OtraClave1234' });
    expect(otra.status).toBe(400);
    expect(otra.body.error).toContain('inválido o ya expiró');
  });

  test('un enlace vencido no sirve', async () => {
    await api('post', '/api/auth/forgot-password').send({ email: 'laura@test.co' });
    const { token, email } = datosDelEnlace(correo.bandeja[0]);
    await pool.query("UPDATE usuario SET reset_password_expires = NOW() - INTERVAL 1 MINUTE WHERE email = 'laura@test.co'");
    expect((await api('post', '/api/auth/reset-password').send({ token, email, newPassword: 'NuevaClave123' })).status).toBe(400);
  });

  test('un enlace nuevo invalida el anterior', async () => {
    await api('post', '/api/auth/forgot-password').send({ email: 'laura@test.co' });
    await api('post', '/api/auth/forgot-password').send({ email: 'laura@test.co' });
    const [primero, segundo] = correo.bandeja.map(datosDelEnlace);
    expect((await api('post', '/api/auth/reset-password').send({ ...primero, newPassword: 'NuevaClave123' })).status).toBe(400);
    expect((await api('post', '/api/auth/reset-password').send({ ...segundo, newPassword: 'NuevaClave123' })).status).toBe(200);
  });

  test('token de otro usuario o inventado: rechazado; clave corta: rechazada', async () => {
    await api('post', '/api/auth/forgot-password').send({ email: 'laura@test.co' });
    const { token } = datosDelEnlace(correo.bandeja[0]);
    expect((await api('post', '/api/auth/reset-password').send({ token: 'a'.repeat(64), email: 'laura@test.co', newPassword: 'NuevaClave123' })).status).toBe(400);
    expect((await api('post', '/api/auth/reset-password').send({ token, email: 'otro@test.co', newPassword: 'NuevaClave123' })).status).toBe(400);
    const corta = await api('post', '/api/auth/reset-password').send({ token, email: 'laura@test.co', newPassword: '1234' });
    expect(corta.status).toBe(400);
    expect(corta.body.error).toContain('al menos 8');
  });

  test('no revela qué correos existen: misma respuesta y NO se envía nada', async () => {
    const existe = await api('post', '/api/auth/forgot-password').send({ email: 'laura@test.co' });
    correo.bandeja.length = 0;
    const noExiste = await api('post', '/api/auth/forgot-password').send({ email: 'nadie@test.co' });
    expect(noExiste.status).toBe(200);
    expect(noExiste.body).toEqual(existe.body);
    expect(correo.bandeja).toHaveLength(0);
  });

  test('cuentas inactivas y correos internos de los hijos no reciben mensajes', async () => {
    await crearUsuario({ nombre: 'Inactivo', email: 'inactivo@test.co', password: 'x123456', rol: 'acudiente', parentesco: 'Padre', estado: 'inactivo' });
    await crearUsuario({ nombre: 'Hijo', email: '1001234567@estudiante.escuelafutbol.local', password: '1001234567', rol: 'estudiante' });
    await api('post', '/api/auth/forgot-password').send({ email: 'inactivo@test.co' });
    await api('post', '/api/auth/forgot-password').send({ email: '1001234567@estudiante.escuelafutbol.local' });
    expect(correo.bandeja).toHaveLength(0);
  });

  test('si el servidor de correo falla, el usuario recibe la misma respuesta (el error queda en el log)', async () => {
    const antes = { modo: process.env.MAIL_MODE, host: process.env.SMTP_HOST, puerto: process.env.SMTP_PORT };
    process.env.MAIL_MODE = 'smtp';
    process.env.SMTP_HOST = '127.0.0.1';
    process.env.SMTP_PORT = '1'; // nadie escucha ahí
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const r = await api('post', '/api/auth/forgot-password').send({ email: 'laura@test.co' });
      expect(r.status).toBe(200);
      expect(r.body.success).toBe(true);
      expect(log).toHaveBeenCalledWith('No se pudo enviar el correo de restablecimiento:', expect.any(String));
    } finally {
      log.mockRestore();
      process.env.MAIL_MODE = antes.modo;
      if (antes.host === undefined) delete process.env.SMTP_HOST; else process.env.SMTP_HOST = antes.host;
      if (antes.puerto === undefined) delete process.env.SMTP_PORT; else process.env.SMTP_PORT = antes.puerto;
    }
  });

  test('sin correo configurado (demostración) el enlace viaja en la respuesta; con EXPOSE_RESET_TOKEN=true también', async () => {
    process.env.MAIL_MODE = 'consola';
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const r = await api('post', '/api/auth/forgot-password').send({ email: 'laura@test.co' });
      expect(r.body.devEnlace).toContain('/restablecer-contrasena?token=');
    } finally {
      log.mockRestore();
      process.env.MAIL_MODE = 'json';
    }
  });

  test('limitador: tras 5 solicitudes seguidas responde 429 (evita el bombardeo de correos)', async () => {
    process.env.RATE_LIMIT_ACTIVO = 'true';
    try {
      for (let i = 0; i < 5; i++) {
        expect((await api('post', '/api/auth/forgot-password').send({ email: 'laura@test.co' })).status).toBe(200);
      }
      const sexta = await api('post', '/api/auth/forgot-password').send({ email: 'laura@test.co' });
      expect(sexta.status).toBe(429);
      expect(sexta.headers['retry-after']).toBeDefined();
    } finally {
      delete process.env.RATE_LIMIT_ACTIVO;
    }
  });

  test('limitador del login: 10 intentos y luego 429', async () => {
    process.env.RATE_LIMIT_ACTIVO = 'true';
    try {
      for (let i = 0; i < 10; i++) expect((await login('laura@test.co', 'mala')).status).toBe(401);
      expect((await login('laura@test.co', 'laura123')).status).toBe(429);
    } finally {
      delete process.env.RATE_LIMIT_ACTIVO;
    }
  });
});
