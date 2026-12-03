const { SMTPServer } = require('smtp-server');
const { simpleParser } = require('mailparser');
const correo = require('../services/correo.cjs');

const enlace = 'http://localhost:5173/restablecer-contrasena?token=abc123&email=laura%40test.co';
const guardar = { ...process.env };
afterEach(() => { process.env = { ...guardar }; });

describe('Plantillas', () => {
  test('el correo incluye el enlace, la vigencia y escapa el HTML del nombre', () => {
    const p = correo.plantillaRestablecer({ nombre: '<script>alert(1)</script>', enlace, minutos: 60 });
    expect(p.text).toContain(enlace);
    expect(p.text).toContain('60 minutos');
    expect(p.html).toContain(`href="${enlace.replace(/&/g, '&amp;')}"`); // en HTML, & va como &amp;
    expect(p.html).not.toContain('<script>');
    expect(p.html).toContain('&lt;script&gt;');
  });
});

describe('Modos de envío', () => {
  test('json: guarda el mensaje (usado por las pruebas)', async () => {
    process.env.MAIL_MODE = 'json';
    correo.bandeja.length = 0;
    await correo.enviarCorreo({ to: 'a@b.co', subject: 'Hola', text: 'x' });
    expect(correo.bandeja).toHaveLength(1);
  });

  test('consola en producción: falla en vez de imprimir el enlace en el log', async () => {
    process.env.MAIL_MODE = 'consola';
    process.env.NODE_ENV = 'production';
    await expect(correo.enviarCorreo({ to: 'a@b.co', subject: 'Hola', text: 'x' })).rejects.toThrow(/SMTP no configurado/);
  });

  test('sin SMTP_HOST el modo por defecto es consola; con SMTP_HOST es smtp', () => {
    delete process.env.MAIL_MODE; delete process.env.SMTP_HOST;
    expect(correo.modo()).toBe('consola');
    process.env.SMTP_HOST = 'smtp.ejemplo.com';
    expect(correo.modo()).toBe('smtp');
  });
});

describe('SMTP real (servidor de prueba local que habla el protocolo SMTP)', () => {
  let servidor;
  const recibidos = [];
  let puerto;

  beforeAll(async () => {
    servidor = new SMTPServer({
      authOptional: true,
      allowInsecureAuth: true,
      disabledCommands: ['STARTTLS'],
      onAuth(auth, sesion, cb) {
        if (auth.username === 'usuario' && auth.password === 'clave') return cb(null, { user: auth.username });
        return cb(new Error('Credenciales SMTP inválidas'));
      },
      onData(stream, sesion, cb) {
        simpleParser(stream).then((m) => { recibidos.push({ m, usuario: sesion.user }); cb(); }).catch(cb);
      }
    });
    await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
    puerto = servidor.server.address().port;
  });
  afterAll(() => new Promise((ok) => servidor.close(ok)));
  beforeEach(() => { recibidos.length = 0; });

  const configurar = (extra = {}) => {
    delete process.env.MAIL_MODE;
    process.env.SMTP_HOST = '127.0.0.1';
    process.env.SMTP_PORT = String(puerto);
    process.env.SMTP_SECURE = 'false';
    process.env.MAIL_FROM = 'Escuela IERD <no-reply@ierd.test>';
    Object.assign(process.env, extra);
  };

  test('entrega el correo de restablecimiento con el enlace, el remitente y el asunto correctos', async () => {
    configurar({ SMTP_USER: 'usuario', SMTP_PASS: 'clave' });
    await correo.enviarRestablecimiento({ to: 'laura@test.co', nombre: 'Laura', enlace, minutos: 60 });
    expect(recibidos).toHaveLength(1);
    const { m, usuario } = recibidos[0];
    expect(usuario).toBe('usuario'); // se autenticó
    expect(m.subject).toBe('Restablece tu contraseña — Escuela de Fútbol IERD');
    expect(m.from.text).toContain('no-reply@ierd.test');
    expect(m.to.text).toBe('laura@test.co');
    expect(m.text).toContain(enlace);
    expect(m.html).toContain(enlace.replace(/&/g, '&amp;'));
  });

  test('con credenciales SMTP incorrectas el envío falla (y se informa)', async () => {
    configurar({ SMTP_USER: 'usuario', SMTP_PASS: 'incorrecta' });
    await expect(correo.enviarCorreo({ to: 'a@b.co', subject: 's', text: 't' })).rejects.toThrow();
    expect(recibidos).toHaveLength(0);
  });
});
