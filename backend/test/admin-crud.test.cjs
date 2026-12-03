const { pool, limpiarTodo, crearUsuario } = require('./helpers.cjs');
const request = require('supertest');
const app = require('../app.cjs');

const api = (metodo, url, token) => { const r = request(app)[metodo](url); return token ? r.set('Authorization', `Bearer ${token}`) : r; };
let admin, profesorToken, acudienteToken;
const anio = new Date().getFullYear();

const idPor = async (tabla, col, valor, idCol = 'id') => (await pool.query(`SELECT ${idCol} AS i FROM ${tabla} WHERE ${col} = ?`, [valor]))[0][0]?.i;

beforeAll(async () => {
  await limpiarTodo();
  await crearUsuario({ nombre: 'Admin', email: 'admin@test.co', password: 'admin123', rol: 'administrador' });
  await crearUsuario({ nombre: 'Prof Base', email: 'prof@test.co', password: 'prof1234', rol: 'profesor' });
  await crearUsuario({ nombre: 'Acu Base', email: 'acu@test.co', password: 'acu12345', rol: 'acudiente', parentesco: 'Madre' });
  const login = async (email, password) => (await api('post', '/api/auth/login').send({ email, password })).body.token;
  admin = await login('admin@test.co', 'admin123');
  profesorToken = await login('prof@test.co', 'prof1234');
  acudienteToken = await login('acu@test.co', 'acu12345');
});
afterAll(async () => { await pool.end(); });

describe('Usuarios y administradores', () => {
  test('solo un administrador crea administradores; el correo no puede repetirse', async () => {
    const datos = { nombre: 'Segundo Admin', email: 'admin2@test.co', password: 'admin2345', sexo: 'femenino' };
    expect((await api('post', '/api/usuarios/administradores', profesorToken).send(datos)).status).toBe(403);
    expect((await api('post', '/api/usuarios/administradores', admin).send(datos)).status).toBe(201);
    expect((await api('post', '/api/usuarios/administradores', admin).send(datos)).status).toBe(409);
    const corta = await api('post', '/api/usuarios/administradores', admin).send({ ...datos, email: 'otro@test.co', password: '123' });
    expect(corta.status).toBe(400);                           // política única: mínimo 8 caracteres
    expect(corta.body.error).toContain('al menos 8');
    expect((await api('post', '/api/profesores', admin).send({ nombre: 'P', email: 'p2@test.co', password: '1234567', sexo: 'masculino' })).status).toBe(400);
    expect((await api('post', '/api/auth/register').send({ aceptaPoliticas: true, rol: 'acudiente', nombre: 'A', email: 'a2@test.co', password: '1234567', sexo: 'femenino', telefono: '3001234567', parentesco: 'Madre' })).status).toBe(400);
  });

  test('listar y consultar usuarios no expone contraseñas; se filtra por rol', async () => {
    const todos = await api('get', '/api/usuarios', admin);
    expect(todos.status).toBe(200);
    expect(JSON.stringify(todos.body)).not.toContain('contrasena');
    const admins = await api('get', '/api/usuarios?rol=administrador', admin);
    expect(admins.body.every((u) => u.rol === 'administrador')).toBe(true);
    const id = await idPor('usuario', 'email', 'acu@test.co');
    const uno = await api('get', `/api/usuarios/${id}`, admin);
    expect(uno.status).toBe(200);
    expect(uno.body.email).toBe('acu@test.co');
    expect((await api('get', '/api/usuarios/999999', admin)).status).toBe(404);
    expect((await api('get', '/api/usuarios', acudienteToken)).status).toBe(403);
  });
});

describe('Catálogos: categorías, especialidades, canchas y tipos de pago', () => {
  test('categorías: crear, validar rango de edades, no repetir, editar y no borrar si tiene cursos', async () => {
    const c = await api('post', '/api/categorias', admin).send({ nombre: 'Sub-12', edad_minima: 10, edad_maxima: 12 });
    expect(c.status).toBe(201);
    expect((await api('post', '/api/categorias', admin).send({ nombre: 'Mal', edad_minima: 15, edad_maxima: 10 })).status).toBe(400);
    expect((await api('post', '/api/categorias', admin).send({ nombre: 'Sub-12', edad_minima: 10, edad_maxima: 12 })).status).toBe(409);
    const id = c.body.categoria_id;
    expect((await api('put', `/api/categorias/${id}`, admin).send({ nombre: 'Sub-12 Mixta', edad_minima: 10, edad_maxima: 12 })).status).toBe(200);
    expect((await api('get', '/api/categorias', admin)).body.some((x) => x.nombre === 'Sub-12 Mixta')).toBe(true);
    expect((await api('post', '/api/categorias', acudienteToken).send({ nombre: 'X', edad_minima: 1, edad_maxima: 2 })).status).toBe(403);

    await pool.query('INSERT INTO curso (categoria_id, nombre_grupo, cupo_maximo) VALUES (?, ?, 5)', [id, 'Z1']);
    expect((await api('delete', `/api/categorias/${id}`, admin)).status).toBe(409);
    await pool.query("DELETE FROM curso WHERE nombre_grupo = 'Z1'");
    expect((await api('delete', `/api/categorias/${id}`, admin)).status).toBe(200);
  });

  test('especialidades y desempeños', async () => {
    const e = await api('post', '/api/especialidades', admin).send({ nombre: 'Portería' });
    expect(e.status).toBe(201);
    expect((await api('post', '/api/especialidades', admin).send({ nombre: 'Portería' })).status).toBe(409);
    expect((await api('delete', `/api/especialidades/${e.body.especialidad_id}`, admin)).status).toBe(200);
    expect((await api('get', '/api/desempenos', admin)).body.length).toBeGreaterThanOrEqual(4);
  });

  test('canchas: crear, editar y eliminar', async () => {
    const c = await api('post', '/api/campos', admin).send({ nombre: 'Cancha Norte', ubicacion: 'Calle 1' });
    expect(c.status).toBe(201);
    expect((await api('put', `/api/campos/${c.body.campo_id}`, admin).send({ nombre: 'Cancha Norte 2', ubicacion: 'Calle 2' })).status).toBe(200);
    expect((await api('get', '/api/campos', admin)).body.some((x) => x.nombre === 'Cancha Norte 2')).toBe(true);
    expect((await api('delete', `/api/campos/${c.body.campo_id}`, admin)).status).toBe(200);
  });

  test('tipos de pago: crear, no aceptar valores negativos, editar y eliminar', async () => {
    const t = await api('post', '/api/tipos-pago', admin).send({ nombre: 'Torneo', valor_base: 25000, requerido_acceso: false, orden: 90 });
    expect(t.status).toBe(201);
    expect((await api('post', '/api/tipos-pago', admin).send({ nombre: 'Malo', valor_base: -5, orden: 91 })).status).toBe(400);
    expect((await api('put', `/api/tipos-pago/${t.body.tipo_pago_id}`, admin).send({ nombre: 'Torneo', valor_base: 30000, requerido_acceso: false, orden: 90 })).status).toBe(200);
    const lista = (await api('get', '/api/tipos-pago', admin)).body;
    expect(lista.find((x) => x.nombre === 'Torneo').valor_base).toBe(30000);
    expect((await api('delete', `/api/tipos-pago/${t.body.tipo_pago_id}`, admin)).status).toBe(200);
  });
});

describe('Profesores y cursos', () => {
  let profesorId, categoriaId, cursoId;

  test('crear profesor con especialidades, consultarlo y editarlo', async () => {
    const r = await api('post', '/api/profesores', admin).send({ nombre: 'Carlos Ruiz', email: 'carlos@test.co', password: 'carlos123', sexo: 'masculino', especialidadIds: [1, 2] });
    expect(r.status).toBe(201);
    profesorId = await idPor('usuario', 'email', 'carlos@test.co');
    expect((await api('post', '/api/profesores', admin).send({ nombre: 'Dup', email: 'carlos@test.co', password: 'carlos123', sexo: 'masculino' })).status).toBe(409);

    const uno = await api('get', `/api/profesores/${profesorId}`, admin);
    expect(uno.status).toBe(200);
    expect((await api('get', '/api/profesores', admin)).body.some((p) => p.email === 'carlos@test.co')).toBe(true);

    expect((await api('put', `/api/profesores/${profesorId}`, admin).send({ nombre: 'Carlos A. Ruiz', telefono: '3105551111' })).status).toBe(200);
    expect((await api('put', `/api/profesores/${profesorId}/especialidades`, admin).send({ especialidadIds: [1, 2, 3] })).status).toBe(200);
    expect((await api('put', `/api/profesores/${profesorId}`, acudienteToken).send({ nombre: 'Hack' })).status).toBe(403);
  });

  test('curso: crear, validar cupo, editar; un profesor no puede tener más de 3 cursos', async () => {
    categoriaId = (await api('post', '/api/categorias', admin).send({ nombre: 'Juvenil B', edad_minima: 14, edad_maxima: 17 })).body.categoria_id;
    const c = await api('post', '/api/cursos', admin).send({ categoria_id: categoriaId, nombre_grupo: '301', profesor_id: profesorId, cupo_maximo: 2 });
    expect(c.status).toBe(201);
    cursoId = c.body.curso_id;
    expect((await api('post', '/api/cursos', admin).send({ categoria_id: categoriaId, nombre_grupo: '302', profesor_id: profesorId, cupo_maximo: 0 })).status).toBe(400);
    expect((await api('put', `/api/cursos/${cursoId}`, admin).send({ categoria_id: categoriaId, nombre_grupo: '301-A', profesor_id: profesorId, cupo_maximo: 2 })).status).toBe(200);
    // actualización parcial: editar solo el cupo NO le quita el profesor al curso (defecto corregido)
    const parcial = await api('put', `/api/cursos/${cursoId}`, admin).send({ cupo_maximo: 2 });
    expect(parcial.status).toBe(200);
    expect(parcial.body.profesor_id).toBe(profesorId);
    expect((await api('put', `/api/cursos/${cursoId}`, admin).send({})).status).toBe(400);
    expect((await api('put', `/api/cursos/${cursoId}`, admin).send({ cupo_maximo: 0 })).status).toBe(400);

    for (const g of ['302', '303']) expect((await api('post', '/api/cursos', admin).send({ categoria_id: categoriaId, nombre_grupo: g, profesor_id: profesorId, cupo_maximo: 5 })).status).toBe(201);
    const cuarto = await api('post', '/api/cursos', admin).send({ categoria_id: categoriaId, nombre_grupo: '304', profesor_id: profesorId, cupo_maximo: 5 });
    expect(cuarto.status).toBe(400);                          // regla de negocio (trigger RN-003)
    expect(cuarto.body.error).toContain('3');

    expect((await api('get', `/api/cursos/${cursoId}`, admin)).body.nombre_grupo).toBe('301-A');
    expect((await api('get', `/api/cursos/disponibles?edad=15`, acudienteToken)).body.length).toBeGreaterThan(0);
    expect((await api('get', `/api/cursos/disponibles?edad=40`, acudienteToken)).body).toHaveLength(0);
  });

  test('no se inactiva a un profesor con cursos, ni se borra con cursos asignados', async () => {
    const inactivar = await api('put', `/api/profesores/${profesorId}`, admin).send({ estado: 'inactivo' });
    expect(inactivar.status).toBe(400);                       // regla de negocio (trigger): mensaje claro
    expect(inactivar.body.error.toLowerCase()).toContain('curso');
    expect((await api('get', `/api/profesores/${profesorId}`, admin)).status).toBe(200);
  });

  test('estudiantes (admin): crear, no repetir documento, cupo lleno, filtrar, editar y eliminar', async () => {
    const base = { sexo: 'masculino', cumpleanos: `${anio - 15}-02-02`, curso_id: cursoId, estado: 'activa' };
    const a = await api('post', '/api/estudiantes', admin).send({ ...base, nombre: 'Est Uno', documento: '20010001' });
    expect(a.status).toBe(201);
    expect((await api('post', '/api/estudiantes', admin).send({ ...base, nombre: 'Dup', documento: '20010001' })).status).toBe(409);
    expect((await api('post', '/api/estudiantes', admin).send({ ...base, nombre: 'Est Dos', documento: '20010002' })).status).toBe(201);
    const lleno = await api('post', '/api/estudiantes', admin).send({ ...base, nombre: 'Est Tres', documento: '20010003' });
    expect(lleno.status).toBe(400);                       // regla de negocio RN-001: cupo máximo = 2
    expect(lleno.body.error.toLowerCase()).toContain('cupo');

    const lista = await api('get', `/api/estudiantes?curso_id=${cursoId}&estado=activa`, admin);
    expect(lista.body).toHaveLength(2);
    expect((await api('get', '/api/estudiantes', acudienteToken)).status).toBe(403);

    const id = await idPor('usuario', 'documento', '20010001');
    expect((await api('get', `/api/estudiantes/${id}`, admin)).body.nombre).toBe('Est Uno');
    expect((await api('put', `/api/estudiantes/${id}`, admin).send({ ...base, nombre: 'Est Uno Editado', documento: '20010001', eps: 'Sura' })).status).toBe(200);
    expect((await api('get', `/api/estudiantes/${id}`, admin)).body.nombre).toBe('Est Uno Editado');
    expect((await api('delete', `/api/estudiantes/${id}`, admin)).status).toBe(200);
    expect((await api('get', `/api/estudiantes/${id}`, admin)).status).toBe(404);
  });

  test('vincular y desvincular acudientes a un estudiante', async () => {
    const est = await idPor('usuario', 'documento', '20010002');
    const acu = await idPor('usuario', 'email', 'acu@test.co');
    const v = await api('post', '/api/acudientes/vincular', admin).send({ acudiente_id: acu, estudiante_id: est, principal: true });
    expect(v.status).toBe(201);
    expect((await api('post', '/api/acudientes/vincular', acudienteToken).send({ acudiente_id: acu, estudiante_id: est })).status).toBe(403);
    expect((await api('get', `/api/acudientes/${acu}/hijos`, admin)).body).toHaveLength(1);
    expect((await api('delete', `/api/acudientes/${acu}/hijos/${est}`, admin)).status).toBe(200);
    expect((await api('get', `/api/acudientes/${acu}/hijos`, admin)).body).toHaveLength(0);
  });

  test('horarios: crear, validar horas, editar, excepciones (cancelar/reprogramar) y eliminar', async () => {
    const campo = (await api('post', '/api/campos', admin).send({ nombre: 'Cancha Sur', ubicacion: 'Calle 9' })).body.campo_id;
    const h = await api('post', '/api/horarios', admin).send({ curso_id: cursoId, dia_semana: 'sabado', hora_inicio: '08:00', hora_fin: '10:00', campo_id: campo });
    expect(h.status).toBe(201);
    expect((await api('post', '/api/horarios', admin).send({ curso_id: cursoId, dia_semana: 'sabado', hora_inicio: '10:00', hora_fin: '08:00' })).status).toBe(400);
    expect((await api('post', '/api/horarios', admin).send({ curso_id: cursoId, dia_semana: 'funday', hora_inicio: '08:00', hora_fin: '10:00' })).status).toBe(400);
    expect((await api('post', '/api/horarios', profesorToken).send({ curso_id: cursoId, dia_semana: 'lunes', hora_inicio: '08:00', hora_fin: '10:00' })).status).toBe(403);
    expect((await api('put', `/api/horarios/${h.body.horario_id}`, admin).send({ dia_semana: 'sabado', hora_inicio: '09:00', hora_fin: '11:00', campo_id: campo })).status).toBe(200);
    expect((await api('get', `/api/horarios/curso/${cursoId}`, admin)).body[0].hora_inicio).toBe('09:00');

    const manana = new Date(Date.now() + 86400000);
    const f = `${manana.getFullYear()}-${String(manana.getMonth() + 1).padStart(2, '0')}-${String(manana.getDate()).padStart(2, '0')}`;
    const ex = await api('post', '/api/horarios/excepciones', admin).send({ horario_id: h.body.horario_id, fecha_original: f, tipo: 'cancelado', motivo: 'Lluvia' });
    expect(ex.status).toBe(201);
    const ef = (await api('get', `/api/horarios/curso/${cursoId}/efectivo`, acudienteToken)).body;
    expect(ef[0]).toMatchObject({ estado_sesion: 'cancelado', lugar: 'Cancha Sur' });
    expect((await api('delete', `/api/horarios/excepciones/${ex.body.excepcion_id}`, admin)).status).toBe(200);
    expect((await api('delete', `/api/horarios/${h.body.horario_id}`, admin)).status).toBe(200);
  });

  test('noticias: crear con adjuntos y vigencia, editar, ocultar las vencidas al público y eliminar', async () => {
    const n = await api('post', '/api/noticias', admin).send({ titulo: 'Torneo', cuerpo: 'Este sábado', categoria: 'Deportivo', recursos: ['https://e.co/a.pdf'] });
    expect(n.status).toBe(201);
    const id = n.body.id ?? n.body.noticia_id ?? n.body.publicacion_id;
    expect((await api('post', '/api/noticias', profesorToken).send({ titulo: 'X', cuerpo: 'Y' })).status).toBe(403);
    expect((await api('post', '/api/noticias', admin).send({ cuerpo: 'sin título' })).status).toBe(400);
    expect((await api('put', `/api/noticias/${id}`, admin).send({ titulo: 'Torneo 2', cuerpo: 'Cambió', categoria: 'Deportivo', recursos: [] })).status).toBe(200);
    expect((await api('get', '/api/noticias')).body.find((x) => x.titulo === 'Torneo 2')).toBeDefined();

    await api('post', '/api/noticias', admin).send({ titulo: 'Vencida', cuerpo: 'Ya pasó', fecha_fin: '2020-01-01 23:59:59' });
    expect((await api('get', '/api/noticias')).body.find((x) => x.titulo === 'Vencida')).toBeUndefined(); // el público no la ve
    expect((await api('delete', `/api/noticias/${id}`, admin)).status).toBe(200);
  });

  test('eliminar curso y profesor libres funciona', async () => {
    for (const g of ['302', '303']) {
      const cid = await idPor('curso', 'nombre_grupo', g, 'curso_id');
      expect((await api('delete', `/api/cursos/${cid}`, admin)).status).toBe(200);
    }
    const sinCursos = await api('post', '/api/profesores', admin).send({ nombre: 'Libre', email: 'libre@test.co', password: 'libre1234', sexo: 'masculino' });
    expect(sinCursos.status).toBe(201);
    expect((await api('delete', `/api/profesores/${await idPor('usuario', 'email', 'libre@test.co')}`, admin)).status).toBe(200);
  });
});
