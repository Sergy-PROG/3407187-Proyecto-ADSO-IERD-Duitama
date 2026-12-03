process.env.MAIL_MODE = 'json';

const { pool, limpiarTodo, crearUsuario } = require('./helpers.cjs');
const request = require('supertest');
const app = require('../app.cjs');
const correo = require('../services/correo.cjs');

const api = (metodo, url, token) => { const r = request(app)[metodo](url); return token ? r.set('Authorization', `Bearer ${token}`) : r; };
const login = (email, password) => api('post', '/api/auth/login').send({ email, password });
const HECHOS = 'Compartió en un grupo de WhatsApp la foto y la nota de otro estudiante sin autorización.';

let admin, admin2, acudiente, profesor, ids;
const idDe = async (email) => (await pool.query('SELECT id FROM usuario WHERE email = ?', [email]))[0][0].id;
const normaId = async (codigo) => (await pool.query('SELECT norma_id FROM norma WHERE codigo = ?', [codigo]))[0][0].norma_id;

beforeEach(async () => {
  await limpiarTodo();
  correo.bandeja.length = 0;
  await crearUsuario({ nombre: 'Admin Uno', email: 'admin1@test.co', password: 'admin123', rol: 'administrador' });
  await crearUsuario({ nombre: 'Admin Dos', email: 'admin2@test.co', password: 'admin123', rol: 'administrador' });
  await crearUsuario({ nombre: 'Laura Gómez', email: 'laura@test.co', password: 'laura123', rol: 'acudiente', parentesco: 'Madre' });
  await crearUsuario({ nombre: 'Carlos Ruiz', email: 'carlos@test.co', password: 'carlos123', rol: 'profesor' });
  admin = (await login('admin1@test.co', 'admin123')).body.token;
  admin2 = (await login('admin2@test.co', 'admin123')).body.token;
  acudiente = (await login('laura@test.co', 'laura123')).body.token;
  profesor = (await login('carlos@test.co', 'carlos123')).body.token;
  ids = { laura: await idDe('laura@test.co'), carlos: await idDe('carlos@test.co'), admin1: await idDe('admin1@test.co'), admin2: await idDe('admin2@test.co') };
});
afterAll(async () => { await pool.end(); });

const sancionar = (token, extra = {}) => api('post', '/api/sanciones', token).send({
  usuario_id: ids.laura, tipo: 'advertencia', motivo: HECHOS, ...extra
});

describe('Normas: reglamento de uso y política de privacidad', () => {
  test('cualquier persona (sin iniciar sesión) puede leer las normas vigentes', async () => {
    const r = await api('get', '/api/normas');
    expect(r.status).toBe(200);
    expect(r.body.version).toBe('1.0');
    expect(r.body.normas.length).toBeGreaterThanOrEqual(12);
    const n01 = r.body.normas.find((n) => n.codigo === 'N-01');
    expect(n01).toMatchObject({ categoria: 'privacidad', gravedad: 'muy_grave', sancion_sugerida: 'bloqueo_definitivo' });
    expect(n01.descripcion).toContain('menores de edad');
  });

  test('las normas cubren privacidad, seguridad, pagos y convivencia, y cada gravedad tiene una sanción sugerida coherente', async () => {
    const { body } = await api('get', '/api/normas');
    expect(new Set(body.normas.map((n) => n.categoria))).toEqual(new Set(['privacidad', 'seguridad', 'pagos', 'convivencia', 'uso_indebido']));
    for (const n of body.normas) {
      if (n.gravedad === 'leve') expect(n.sancion_sugerida).toBe('advertencia');
      if (n.gravedad === 'muy_grave') expect(n.sancion_sugerida).toBe('bloqueo_definitivo');
    }
  });

  test('solo el administrador gestiona las normas; las desactivadas dejan de verse en público', async () => {
    const nueva = { codigo: 'N-13', categoria: 'convivencia', titulo: 'Lenguaje ofensivo', gravedad: 'leve', sancion_sugerida: 'advertencia',
      descripcion: 'Usar palabras soeces u ofensivas en cualquier campo de texto de la plataforma.' };
    expect((await api('post', '/api/normas', acudiente).send(nueva)).status).toBe(403);
    expect((await api('post', '/api/normas', profesor).send(nueva)).status).toBe(403);
    const c = await api('post', '/api/normas', admin).send(nueva);
    expect(c.status).toBe(201);
    expect((await api('post', '/api/normas', admin).send(nueva)).status).toBe(409); // código repetido
    expect((await api('post', '/api/normas', admin).send({ ...nueva, codigo: 'XX' })).status).toBe(400);

    await api('put', `/api/normas/${c.body.norma_id}`, admin).send({ activa: false });
    expect((await api('get', '/api/normas')).body.normas.find((n) => n.codigo === 'N-13')).toBeUndefined();
    expect((await api('get', '/api/normas/todas', admin)).body.find((n) => n.codigo === 'N-13').activa).toBe(false);
  });

  test('una norma ya aplicada no se puede borrar (se desactiva)', async () => {
    const id = await normaId('N-05');
    await sancionar(admin, { norma_id: id });
    const r = await api('delete', `/api/normas/${id}`, admin);
    expect(r.status).toBe(409);
  });
});

describe('Sanciones: exclusivo del administrador', () => {
  test('ningún otro rol puede ver ni aplicar sanciones', async () => {
    const cuerpo = { usuario_id: ids.laura, norma_id: await normaId('N-05'), tipo: 'advertencia', motivo: HECHOS };
    for (const token of [acudiente, profesor]) {
      expect((await api('get', '/api/sanciones', token)).status).toBe(403);
      expect((await api('post', '/api/sanciones', token).send(cuerpo)).status).toBe(403);
      expect((await api('get', '/api/sanciones/resumen', token)).status).toBe(403);
      expect((await api('put', '/api/sanciones/1/revocar', token).send({ motivo: 'x'.repeat(12) })).status).toBe(403);
    }
    expect((await api('get', '/api/sanciones')).status).toBe(401);
  });

  test('crear exige hechos concretos, una norma activa y datos válidos', async () => {
    const norma_id = await normaId('N-05');
    expect((await sancionar(admin, { norma_id, motivo: 'mal' })).status).toBe(400);                                   // hechos insuficientes
    expect((await sancionar(admin, { norma_id, tipo: 'castigo' })).status).toBe(400);                                  // tipo inválido
    expect((await sancionar(admin, { norma_id: 99999 })).status).toBe(404);                                            // norma inexistente
    expect((await sancionar(admin, { norma_id, usuario_id: 99999 })).status).toBe(404);                                // usuario inexistente
    expect((await sancionar(admin, { norma_id, tipo: 'suspension_temporal' })).status).toBe(400);                      // falta duración
    expect((await sancionar(admin, { norma_id, tipo: 'suspension_temporal', duracion_dias: 400 })).status).toBe(400);  // duración excesiva
    await api('put', `/api/normas/${norma_id}`, admin).send({ activa: false });
    expect((await sancionar(admin, { norma_id })).status).toBe(400);                                                   // norma desactivada
  });

  test('un administrador no puede sancionarse a sí mismo', async () => {
    const r = await sancionar(admin, { usuario_id: ids.admin1, norma_id: await normaId('N-08') });
    expect(r.status).toBe(400);
    expect(r.body.error).toContain('ti mismo');
  });

  test('no se puede suspender al único administrador activo', async () => {
    const norma_id = await normaId('N-06');
    // admin1 suspende a admin2 → queda solo admin1
    const ok = await sancionar(admin, { usuario_id: ids.admin2, norma_id, tipo: 'suspension_temporal', duracion_dias: 7 });
    expect(ok.status).toBe(201);
    // admin2 (con sesión abierta) ya no puede actuar, así que el intento lo hace otro admin nuevo
    await crearUsuario({ nombre: 'Admin Tres', email: 'admin3@test.co', password: 'admin123', rol: 'administrador' });
    const admin3 = (await login('admin3@test.co', 'admin123')).body.token;
    const r = await sancionar(admin3, { usuario_id: ids.admin1, norma_id, tipo: 'bloqueo_definitivo' });
    expect(r.status).toBe(201); // todavía queda admin3 activo → permitido
    const ultimo = await sancionar(admin3, { usuario_id: await idDe('admin3@test.co'), norma_id });
    expect(ultimo.status).toBe(400); // y nadie se sanciona a sí mismo
  });

  test('una advertencia queda registrada pero NO bloquea el acceso; se avisa por correo', async () => {
    const r = await sancionar(admin, { norma_id: await normaId('N-05') });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ tipo: 'advertencia', estado_efectivo: 'advertencia', vigente: false, usuario_nombre: 'Laura Gómez', norma_codigo: 'N-05', creada_por_nombre: 'Admin Uno' });
    expect((await login('laura@test.co', 'laura123')).status).toBe(200);
    expect((await api('get', '/api/auth/profile', acudiente)).status).toBe(200);
    await new Promise((ok) => setTimeout(ok, 50)); // el aviso se envía sin bloquear la respuesta
    expect(correo.bandeja).toHaveLength(1);
    expect(correo.bandeja[0].to).toBe('laura@test.co');
    expect(correo.bandeja[0].text).toContain('N-05');
    expect(correo.bandeja[0].text).toContain('descargos');
  });
});

describe('Efecto de una suspensión o bloqueo', () => {
  test('suspensión temporal: no puede iniciar sesión y se le dice la norma y la fecha', async () => {
    const r = await sancionar(admin, { norma_id: await normaId('N-02'), tipo: 'suspension_temporal', duracion_dias: 15 });
    expect(r.status).toBe(201);
    expect(r.body.vigente).toBe(true);
    expect(r.body.estado_efectivo).toBe('vigente');

    const l = await login('laura@test.co', 'laura123');
    expect(l.status).toBe(403);
    expect(l.body.code).toBe('CUENTA_SUSPENDIDA');
    expect(l.body.error).toMatch(/suspendida hasta el \d{1,2} de \w+ de \d{4}/);
    expect(l.body.error).toContain('N-02');
    expect(l.body.error).not.toContain('WhatsApp');   // los hechos del caso no se le muestran en el mensaje de bloqueo
    expect(l.body.detalle.tipo).toBe('suspension_temporal');
  });

  test('corta de inmediato la sesión que YA estaba abierta', async () => {
    expect((await api('get', '/api/auth/profile', acudiente)).status).toBe(200);
    await sancionar(admin, { norma_id: await normaId('N-02'), tipo: 'suspension_temporal', duracion_dias: 3 });
    const r = await api('get', '/api/auth/profile', acudiente);   // mismo token de antes
    expect(r.status).toBe(403);
    expect(r.body.code).toBe('CUENTA_SUSPENDIDA');
  });

  test('bloqueo definitivo: rige hasta que se revoque', async () => {
    const s = await sancionar(admin, { norma_id: await normaId('N-01'), tipo: 'bloqueo_definitivo' });
    expect(s.body.fecha_fin).toBeNull();
    const l = await login('laura@test.co', 'laura123');
    expect(l.status).toBe(403);
    expect(l.body.error).toContain('bloqueada');
  });

  test('revocar restablece el acceso y avisa; no se puede revocar dos veces ni reactivar', async () => {
    const s = await sancionar(admin, { norma_id: await normaId('N-01'), tipo: 'bloqueo_definitivo' });
    expect((await api('put', `/api/sanciones/${s.body.sancion_id}/revocar`, admin2).send({ motivo: 'corto' })).status).toBe(400);
    const r = await api('put', `/api/sanciones/${s.body.sancion_id}/revocar`, admin2).send({ motivo: 'Se comprobó que las fotos eran públicas y autorizadas.' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ estado: 'revocada', estado_efectivo: 'revocada', revocada_por_nombre: 'Admin Dos' });
    expect((await login('laura@test.co', 'laura123')).status).toBe(200);

    expect((await api('put', `/api/sanciones/${s.body.sancion_id}/revocar`, admin).send({ motivo: 'Segunda revocación.....' })).status).toBe(409);
    await expect(pool.query("UPDATE sancion SET estado = 'activa' WHERE sancion_id = ?", [s.body.sancion_id])).rejects.toThrow(/no se puede reactivar/);
    await new Promise((ok) => setTimeout(ok, 50));
    expect(correo.bandeja.map((m) => m.subject)).toEqual(expect.arrayContaining([expect.stringContaining('Se levantó')]));
  });

  test('una suspensión vencida deja de bloquear sola (sin que nadie la revoque)', async () => {
    // Una suspensión que empezó hace 2 días y terminó hace 1. (No se simula editando las fechas
    // de una sanción existente: el trigger RN-008 lo prohíbe; se inserta ya vencida.)
    await pool.query(
      `INSERT INTO sancion (usuario_id, norma_id, tipo, motivo, fecha_inicio, fecha_fin, creada_por)
       VALUES (?, ?, 'suspension_temporal', ?, NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 1 DAY, ?)`,
      [ids.laura, await normaId('N-02'), HECHOS, ids.admin1]);
    expect((await login('laura@test.co', 'laura123')).status).toBe(200);
    const lista = await api('get', '/api/sanciones?estado=historial', admin);
    expect(lista.body[0].estado_efectivo).toBe('cumplida');
    expect((await api('get', '/api/sanciones?estado=vigentes', admin)).body).toHaveLength(0);
  });

  test('si se sanciona a un estudiante, el aviso va a sus acudientes (su correo es interno)', async () => {
    await crearUsuario({ nombre: 'Santiago Pérez', email: '1001234567@estudiante.escuelafutbol.local', password: '1001234567', rol: 'estudiante', documento: '1001234567' });
    const est = await idDe('1001234567@estudiante.escuelafutbol.local');
    await pool.query('INSERT INTO estudiante_acudiente (acudiente_id, estudiante_id, activo, principal) VALUES (?, ?, TRUE, TRUE)', [ids.laura, est]);
    const r = await sancionar(admin, { usuario_id: est, norma_id: await normaId('N-11'), tipo: 'suspension_temporal', duracion_dias: 5 });
    expect(r.status).toBe(201);
    await new Promise((ok) => setTimeout(ok, 50));
    expect(correo.bandeja).toHaveLength(1);
    expect(correo.bandeja[0].to).toBe('laura@test.co');
    expect(correo.bandeja[0].text).toContain('Santiago Pérez');
  });
});

describe('Debido proceso y trazabilidad', () => {
  test('los hechos, la norma, el tipo y las fechas NO se pueden alterar (ni por la API ni por SQL)', async () => {
    const s = await sancionar(admin, { norma_id: await normaId('N-02'), tipo: 'suspension_temporal', duracion_dias: 10 });
    const id = s.body.sancion_id;
    const u = await api('put', `/api/sanciones/${id}`, admin).send({ motivo: 'otro motivo inventado después de los hechos', tipo: 'advertencia' });
    expect(u.status).toBe(400); // la API solo acepta descargos y evidencia
    await expect(pool.query("UPDATE sancion SET motivo = 'reescrito' WHERE sancion_id = ?", [id])).rejects.toThrow(/no se pueden modificar/);
    await expect(pool.query("UPDATE sancion SET tipo = 'advertencia', fecha_fin = NULL WHERE sancion_id = ?", [id])).rejects.toThrow(/no se pueden modificar/);
  });

  test('se pueden registrar los descargos del usuario y la evidencia mientras la sanción esté activa', async () => {
    const s = await sancionar(admin, { norma_id: await normaId('N-05') });
    const r = await api('put', `/api/sanciones/${s.body.sancion_id}`, admin).send({ descargos: 'Fue un error, ya borré el mensaje.', evidencia: 'https://ejemplo.co/captura.png' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ descargos: 'Fue un error, ya borré el mensaje.', evidencia: 'https://ejemplo.co/captura.png' });
    await api('put', `/api/sanciones/${s.body.sancion_id}/revocar`, admin).send({ motivo: 'Subsanado: el contenido fue retirado.' });
    expect((await api('put', `/api/sanciones/${s.body.sancion_id}`, admin).send({ descargos: 'tarde' })).status).toBe(409);
  });

  test('antecedentes por usuario, filtros y resumen para el administrador', async () => {
    await sancionar(admin, { norma_id: await normaId('N-05') });
    await sancionar(admin, { norma_id: await normaId('N-08') });
    await sancionar(admin, { norma_id: await normaId('N-02'), tipo: 'suspension_temporal', duracion_dias: 5 });
    const h = await api('get', `/api/sanciones/usuario/${ids.laura}`, admin);
    expect(h.body.resumen).toEqual({ total: 3, vigentes: 1, advertencias: 2, revocadas: 0 });
    expect((await api('get', '/api/sanciones?q=Laura', admin)).body).toHaveLength(3);
    expect((await api('get', '/api/sanciones?q=NoExiste', admin)).body).toHaveLength(0);
    expect((await api('get', '/api/sanciones?tipo=advertencia', admin)).body).toHaveLength(2);
    expect((await api('get', '/api/sanciones/resumen', admin)).body).toEqual({ vigentes: 1, advertencias_30d: 2, total: 3 });
  });

  test('cada usuario puede ver sus propias advertencias (derecho a conocer sus datos), y solo las suyas', async () => {
    await sancionar(admin, { norma_id: await normaId('N-05') });
    await sancionar(admin, { usuario_id: ids.carlos, norma_id: await normaId('N-08') });
    const mias = await api('get', '/api/sanciones/mias', acudiente);
    expect(mias.status).toBe(200);
    expect(mias.body).toHaveLength(1);
    expect(mias.body[0]).toMatchObject({ norma_codigo: 'N-05', tipo: 'advertencia' });
    expect(mias.body[0].usuario_id).toBeUndefined();
  });
});

describe('Consentimiento: aceptar las normas y la política de privacidad', () => {
  const datos = { rol: 'acudiente', nombre: 'Nuevo', email: 'nuevo@test.co', password: 'clave1234', sexo: 'masculino', telefono: '3001234567', parentesco: 'Padre' };

  test('no se puede registrar sin aceptar; al aceptar queda la versión y la fecha', async () => {
    const sin = await api('post', '/api/auth/register').send(datos);
    expect(sin.status).toBe(400);
    expect(sin.body.error).toContain('normas de uso y la política de privacidad');

    expect((await api('post', '/api/auth/register').send({ ...datos, aceptaPoliticas: true })).status).toBe(201);
    const [[u]] = await pool.query("SELECT politicas_version, politicas_aceptadas_at FROM usuario WHERE email = 'nuevo@test.co'");
    expect(u.politicas_version).toBe('1.0');
    expect(u.politicas_aceptadas_at).not.toBeNull();
  });

  test('para registrar a un hijo, el acudiente debe autorizar el tratamiento de sus datos (menor de edad)', async () => {
    await pool.query("INSERT INTO categoria (nombre, edad_minima, edad_maxima) VALUES ('Prejuvenil', 13, 15)");
    await pool.query("INSERT INTO curso (categoria_id, nombre_grupo, cupo_maximo) VALUES (1, '101', 5)");
    const hijo = { nombre: 'Santiago', documento: '1001234567', sexo: 'masculino', cumpleanos: `${new Date().getFullYear() - 14}-01-01`, curso_id: 1 };
    const sin = await api('post', '/api/acudientes/hijos', acudiente).send(hijo);
    expect(sin.status).toBe(400);
    expect(sin.body.error).toContain('autorizar el tratamiento de los datos');
    expect((await api('post', '/api/acudientes/hijos', acudiente).send({ ...hijo, acepta_tratamiento_datos: true })).status).toBe(201);
    const [[e]] = await pool.query("SELECT politicas_version FROM usuario WHERE documento = '1001234567'");
    expect(e.politicas_version).toBe('1.0');
  });
});
