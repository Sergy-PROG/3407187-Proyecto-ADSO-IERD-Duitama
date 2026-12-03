// Prueba de integración: levanta la app real contra una base MySQL/MariaDB.
// ¡BORRA los datos de la base! Por seguridad solo corre si DB_NAME termina en
// "_test" o si es CI (GitHub Actions define CI=true).
process.env.DB_NAME = process.env.DB_NAME || 'escuela_futbol_test';
if (!/_test$/.test(process.env.DB_NAME) && process.env.CI !== 'true') {
  throw new Error(`Por seguridad no se corren las pruebas contra "${process.env.DB_NAME}" (usa una base que termine en _test).`);
}
process.env.JWT_SECRET = 'secreto-de-pruebas';
process.env.PASARELA_MODO = 'simulado';
process.env.WOMPI_EVENTS_SECRET = 'secreto_eventos_pruebas';
process.env.FRONTEND_URL = 'http://localhost:5173';
process.env.PAGO_MONTO_MINIMO = '5000';

const request = require('supertest');
const bcrypt = require('bcryptjs');
const pool = require('../config/database.cjs');
const app = require('../app.cjs');
const pasarela = require('../services/pasarela.cjs');
const { marcarVencidos } = require('../services/pagos.cjs');

const api = (metodo, url, token) => {
  const r = request(app)[metodo](url);
  return token ? r.set('Authorization', `Bearer ${token}`) : r;
};

const anio = new Date().getFullYear();
const nacido = (edad) => `${anio - edad}-01-01`;

async function limpiar() {
  const conn = await pool.getConnection();
  try {
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const t of ['transaccion_pago', 'pago', 'detalle_asistencia', 'asistencia', 'nota', 'observacion', 'inscripcion',
      'estudiante_acudiente', 'horario_excepcion', 'horario', 'campo', 'curso', 'categoria', 'profesor_especialidad',
      'recurso_publicacion', 'publicacion', 'historial_foto', 'sancion', 'usuario']) {
      await conn.query(`TRUNCATE TABLE ${t}`);
    }
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    await conn.query("UPDATE tipo_pago SET valor_base = 80000 WHERE nombre = 'inscripcion'");
    await conn.query("UPDATE tipo_pago SET valor_base = 150000 WHERE nombre = 'matricula'");
  } finally { conn.release(); }
}

async function crearUsuarioDirecto(nombre, email, password, rol) {
  await pool.query('INSERT INTO usuario (nombre, email, contrasena, rol, sexo) VALUES (?, ?, ?, ?, ?)',
    [nombre, email, await bcrypt.hash(password, 10), rol, 'masculino']);
}
async function login(email, password) {
  const r = await api('post', '/api/auth/login').send({ email, password });
  return r;
}

const estado = {};

beforeAll(async () => {
  await limpiar();
  await crearUsuarioDirecto('Admin Test', 'admin@test.co', 'admin123', 'administrador');
  estado.admin = (await login('admin@test.co', 'admin123')).body.token;
});

afterAll(async () => { await pool.end(); });

describe('Estructura básica', () => {
  test('health responde y confirma la base de datos', async () => {
    const r = await api('get', '/api/health');
    expect(r.status).toBe(200);
    expect(r.body.db).toBe('OK');
  });

  test('catálogos sembrados: inscripción y matrícula requeridas, en ese orden', async () => {
    const r = await api('get', '/api/tipos-pago', estado.admin);
    const req = r.body.filter((t) => t.requerido_acceso);
    expect(req.map((t) => t.nombre)).toEqual(['inscripcion', 'matricula']);
    expect(Number(req[0].valor_base)).toBe(80000);
  });

  test('admin crea categoría, profesor y curso MIXTO (sin género)', async () => {
    const cat = await api('post', '/api/categorias', estado.admin).send({ nombre: 'Prejuvenil', edad_minima: 13, edad_maxima: 15 });
    expect(cat.status).toBe(201);
    estado.categoriaId = cat.body.categoria_id;

    const prof = await api('post', '/api/profesores', estado.admin).send({
      nombre: 'Carlos Ruiz', email: 'carlos@test.co', password: 'carlos123', sexo: 'masculino', especialidadIds: [1, 2, 3]
    });
    expect(prof.status).toBe(201);
    expect(prof.body.especialidades).toBe('pases, regates, tiro');
    estado.profId = prof.body.id;

    const curso = await api('post', '/api/cursos', estado.admin).send({
      categoria_id: estado.categoriaId, nombre_grupo: '101', profesor_id: estado.profId, cupo_maximo: 2
    });
    expect(curso.status).toBe(201);
    expect(curso.body).not.toHaveProperty('genero');
    expect(curso.body.cupos_libres).toBe(2);
    estado.cursoId = curso.body.curso_id;

    estado.prof = (await login('carlos@test.co', 'carlos123')).body.token;
  });
});

describe('Registro del acudiente y botón "+" (agregar hijo)', () => {
  test('el estudiante no se autoregistra', async () => {
    const r = await api('post', '/api/auth/register').send({ aceptaPoliticas: true, rol: 'estudiante', nombre: 'X', email: 'x@x.co', password: 'abc123', sexo: 'masculino' });
    expect(r.status).toBe(400);
  });

  test('profesores y administradores tampoco se autoregistran (los crea un administrador)', async () => {
    for (const rol of ['profesor', 'administrador']) {
      const r = await api('post', '/api/auth/register').send({ aceptaPoliticas: true, rol, nombre: 'Intruso', email: `${rol}@intruso.co`, password: 'clave1234', sexo: 'masculino' });
      expect(r.status).toBe(400);
      expect(r.body.error).toContain('Solo los acudientes');
    }
    const [[{ n }]] = await pool.query("SELECT COUNT(*) AS n FROM usuario WHERE email LIKE '%@intruso.co'");
    expect(n).toBe(0);
  });

  test('registro de acudiente y login', async () => {
    const r = await api('post', '/api/auth/register').send({ aceptaPoliticas: true,
      rol: 'acudiente', nombre: 'Laura Gómez', email: 'laura@test.co', password: 'laura123', sexo: 'femenino', telefono: '3001234567', parentesco: 'Madre'
    });
    expect(r.status).toBe(201);
    const l = await login('laura@test.co', 'laura123');
    expect(l.status).toBe(200);
    estado.acu = l.body.token;
    expect(l.body.user.rol).toBe('acudiente');
  });

  test('cursos disponibles para la edad del hijo', async () => {
    const r = await api('get', '/api/cursos/disponibles?edad=14', estado.acu);
    expect(r.body.map((c) => c.curso_id)).toContain(estado.cursoId);
    const fuera = await api('get', '/api/cursos/disponibles?edad=5', estado.acu);
    expect(fuera.body).toEqual([]);
  });

  test('"+" rechaza un curso cuya categoría no corresponde a la edad', async () => {
    const r = await api('post', '/api/acudientes/hijos', estado.acu).send({ acepta_tratamiento_datos: true,
      nombre: 'Niño Chico', documento: '1000000001', sexo: 'masculino', cumpleanos: nacido(6), curso_id: estado.cursoId
    });
    expect(r.status).toBe(400);
    expect(r.body.error).toContain('no corresponde a la categoría Prejuvenil');
  });

  test('"+" registra al hijo: queda PENDIENTE con inscripción y matrícula por pagar', async () => {
    const r = await api('post', '/api/acudientes/hijos', estado.acu).send({ acepta_tratamiento_datos: true,
      nombre: 'Santiago Pérez', documento: '1001234567', sexo: 'masculino', cumpleanos: nacido(14), eps: 'Sanitas', curso_id: estado.cursoId
    });
    expect(r.status).toBe(201);
    expect(r.body.estado_inscripcion).toBe('pendiente');
    expect(r.body.acceso.activo).toBe(false);
    expect(r.body.acceso.situacion).toBe('PENDIENTE_INSCRIPCION');
    expect(r.body.acceso.mensaje).toBe('Falta pagar la inscripción ($80.000).');
    expect(r.body.resumen_pagos).toEqual({ total: 230000, pagado: 0, falta: 230000 });
    estado.hijo = r.body.estudiante_id;
  });

  test('el documento no se puede repetir (no se vincula a un niño ajeno por documento)', async () => {
    const r = await api('post', '/api/acudientes/hijos', estado.acu).send({ acepta_tratamiento_datos: true,
      nombre: 'Otro', documento: '1001234567', sexo: 'masculino', cumpleanos: nacido(14), curso_id: estado.cursoId
    });
    expect(r.status).toBe(409);
  });

  test('GET /acudientes/hijos lista al hijo con su estado de acceso', async () => {
    const r = await api('get', '/api/acudientes/hijos', estado.acu);
    expect(r.body).toHaveLength(1);
    expect(r.body[0]).toMatchObject({ estudiante_nombre: 'Santiago Pérez', grupo: '101', categoria: 'Prejuvenil', edad: 14 });
  });
});

describe('Candado de acceso por pago', () => {
  test('el estudiante NO entra y se le dice qué falta (login bloqueado)', async () => {
    const r = await login('1001234567@estudiante.escuelafutbol.local', '1001234567');
    expect(r.status).toBe(403);
    expect(r.body.code).toBe('ACCESO_BLOQUEADO');
    expect(r.body.situacion).toBe('PENDIENTE_INSCRIPCION');
    expect(r.body.error).toBe('Falta pagar la inscripción ($80.000).');
    expect(r.body.token).toBeUndefined();
  });

  test('con contraseña incorrecta no se revela nada del estado de pago', async () => {
    const r = await login('1001234567@estudiante.escuelafutbol.local', 'incorrecta');
    expect(r.status).toBe(401);
    expect(r.body.situacion).toBeUndefined();
  });

  test('el acudiente SÍ entra (necesita entrar para pagar)', async () => {
    const r = await login('laura@test.co', 'laura123');
    expect(r.status).toBe(200);
  });

  test('aunque llame la API directo, no ve la información del hijo sin pagar', async () => {
    for (const ruta of [`/api/notas/estudiante/${estado.hijo}`, `/api/asistencias/estudiante/${estado.hijo}`,
      `/api/estudiantes/${estado.hijo}`, `/api/observaciones/estudiante/${estado.hijo}`]) {
      const r = await api('get', ruta, estado.acu);
      expect(r.status).toBe(403);
      expect(r.body.code).toBe('ACCESO_BLOQUEADO');
    }
  });

  test('sí puede ver y pagar sus obligaciones', async () => {
    const r = await api('get', `/api/pagos/estudiante/${estado.hijo}`, estado.acu);
    expect(r.status).toBe(200);
    expect(r.body.map((p) => p.tipo_pago)).toEqual(['inscripcion', 'matricula']);
    estado.pagoInsc = r.body[0].pago_id;
    estado.pagoMat = r.body[1].pago_id;
  });

  test('otro acudiente no ve ni paga lo de ese hijo', async () => {
    await api('post', '/api/auth/register').send({ aceptaPoliticas: true, rol: 'acudiente', nombre: 'Otro Padre', email: 'otro@test.co', password: 'otro1234', sexo: 'masculino', telefono: '3000000000', parentesco: 'Padre' });
    estado.acu2 = (await login('otro@test.co', 'otro1234')).body.token;
    expect((await api('get', `/api/pagos/estudiante/${estado.hijo}`, estado.acu2)).status).toBe(403);
    expect((await api('post', `/api/pagos/${estado.pagoInsc}/checkout`, estado.acu2).send({})).status).toBe(403);
  });
});

describe('Pagos: abonos, detección del monto y acceso', () => {
  const pagar = async (token, pagoId, monto, resultado = 'aprobada') => {
    const c = await api('post', `/api/pagos/${pagoId}/checkout`, token).send(monto === undefined ? {} : { monto });
    if (c.status !== 201) return { checkout: c };
    const s = await api('post', `/api/pagos/simulado/${c.body.referencia}`, token).send({ resultado });
    return { checkout: c, simulado: s };
  };
  const saldos = async () => (await api('get', `/api/pagos/estudiante/${estado.hijo}`, estado.acu)).body;
  const loginHijo = () => login('1001234567@estudiante.escuelafutbol.local', '1001234567');

  test('no se puede pagar la matrícula antes que la inscripción', async () => {
    const r = await api('post', `/api/pagos/${estado.pagoMat}/checkout`, estado.acu).send({});
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('Primero debes completar el pago de la inscripción');
  });

  test('valida el monto: mínimo y máximo', async () => {
    const bajo = await api('post', `/api/pagos/${estado.pagoInsc}/checkout`, estado.acu).send({ monto: 1000 });
    expect(bajo.status).toBe(400);
    expect(bajo.body.error).toContain('monto mínimo');
    const alto = await api('post', `/api/pagos/${estado.pagoInsc}/checkout`, estado.acu).send({ monto: 90000 });
    expect(alto.status).toBe(400);
    expect(alto.body.error).toContain('supera lo que falta');
  });

  test('el checkout simulado devuelve la URL de la pantalla de pago', async () => {
    const c = await api('post', `/api/pagos/${estado.pagoInsc}/checkout`, estado.acu).send({ monto: 30000 });
    expect(c.status).toBe(201);
    expect(c.body.pasarela).toBe('simulada');
    expect(c.body.checkout_url).toBe(`http://localhost:5173/pago-simulado?ref=${c.body.referencia}`);
    const t = await api('get', `/api/pagos/transaccion/${c.body.referencia}`, estado.acu);
    expect(t.body).toMatchObject({ estado: 'pendiente', monto: 30000, tipo_pago: 'inscripcion' });
  });

  test('un pago RECHAZADO no suma', async () => {
    const { simulado } = await pagar(estado.acu, estado.pagoInsc, 30000, 'rechazada');
    expect(simulado.body.estado).toBe('rechazada');
    const [insc] = await saldos();
    expect(insc.pagado).toBe(0);
  });

  test('abono parcial aprobado: detecta lo que falta y el hijo SIGUE sin entrar', async () => {
    const { simulado } = await pagar(estado.acu, estado.pagoInsc, 30000);
    estado.refAbono = simulado.body.referencia;
    const [insc] = await saldos();
    expect(insc).toMatchObject({ pagado: 30000, falta: 50000, estado: 'pendiente' });
    const l = await loginHijo();
    expect(l.status).toBe(403);
    expect(l.body.error).toBe('De la inscripción se han pagado $30.000; faltan $50.000.');
  });

  test('es idempotente: repetir la aprobación no acredita el dinero dos veces', async () => {
    await api('post', `/api/pagos/simulado/${estado.refAbono}`, estado.acu).send({ resultado: 'aprobada' });
    await api('post', `/api/pagos/confirmar`, estado.acu).send({ referencia: estado.refAbono });
    const [insc] = await saldos();
    expect(insc.pagado).toBe(30000);
  });

  test('completa la inscripción: ahora pide la matrícula y aún NO entra', async () => {
    await pagar(estado.acu, estado.pagoInsc); // por defecto paga lo que falta ($50.000)
    const [insc] = await saldos();
    expect(insc).toMatchObject({ pagado: 80000, falta: 0, estado: 'pagado' });
    const l = await loginHijo();
    expect(l.status).toBe(403);
    expect(l.body.situacion).toBe('PENDIENTE_MATRICULA');
    expect(l.body.error).toBe('Inscripción pagada ✓. Falta pagar la matrícula ($150.000).');
  });

  test('no se puede pagar de más una obligación ya completa', async () => {
    const r = await api('post', `/api/pagos/${estado.pagoInsc}/checkout`, estado.acu).send({});
    expect(r.status).toBe(409);
  });

  test('paga la matrícula completa: la inscripción pasa a ACTIVA y el hijo entra', async () => {
    await pagar(estado.acu, estado.pagoMat);
    const hijos = await api('get', '/api/acudientes/hijos', estado.acu);
    expect(hijos.body[0].estado_inscripcion).toBe('activa');
    expect(hijos.body[0].acceso).toMatchObject({ activo: true, situacion: 'ACTIVA' });

    const l = await loginHijo();
    expect(l.status).toBe(200);
    expect(l.body.user.rol).toBe('estudiante');
    estado.estudiante = l.body.token;
  });

  test('ya con acceso, el acudiente y el estudiante ven la información', async () => {
    expect((await api('get', `/api/estudiantes/${estado.hijo}`, estado.acu)).body).toMatchObject({ nombre: 'Santiago Pérez', estado: 'activa', nombre_grupo: '101' });
    expect((await api('get', `/api/notas/estudiante/${estado.hijo}`, estado.estudiante)).status).toBe(200);
    expect((await api('get', `/api/notas/estudiante/${estado.hijo}`, estado.acu2)).status).toBe(403);
  });
});

describe('Notas y asistencia sobre la inscripción', () => {
  test('el profesor del curso califica; el acudiente lo ve con su desempeño', async () => {
    const r = await api('post', '/api/notas', estado.prof).send({
      estudiante_id: estado.hijo, fecha: '2026-09-15',
      detalle: [{ especialidad_id: 1, calificacion: 8.5 }, { especialidad_id: 2, calificacion: 9.5 }, { especialidad_id: 3, calificacion: 5.5 }]
    });
    expect(r.status).toBe(201);
    expect(r.body.profesor_nombre).toBe('Carlos Ruiz');
    expect(r.body.fecha).toBe('2026-09-15');

    const v = await api('get', `/api/notas/estudiante/${estado.hijo}`, estado.acu);
    expect(v.body).toHaveLength(1);
    const porNombre = Object.fromEntries(v.body[0].detalle.map((d) => [d.especialidad, d]));
    expect(porNombre.regates).toMatchObject({ calificacion: 8.5, desempeno: 'Bueno' });
    expect(porNombre.pases).toMatchObject({ calificacion: 9.5, desempeno: 'Excelente' });
    expect(porNombre.tiro).toMatchObject({ calificacion: 5.5, desempeno: 'Bajo' });
  });

  test('rechaza calificaciones fuera de 0-10, repetidas en el día, o de otro profesor', async () => {
    const fuera = await api('post', '/api/notas', estado.prof).send({ estudiante_id: estado.hijo, fecha: '2026-09-16', detalle: [{ especialidad_id: 1, calificacion: 15 }] });
    expect(fuera.status).toBe(400);
    const dup = await api('post', '/api/notas', estado.prof).send({ estudiante_id: estado.hijo, fecha: '2026-09-15', detalle: [{ especialidad_id: 1, calificacion: 7 }] });
    expect(dup.status).toBe(409);

    await api('post', '/api/profesores', estado.admin).send({ nombre: 'Otro Profe', email: 'otroprofe@test.co', password: 'profe123', sexo: 'masculino' });
    const otro = (await login('otroprofe@test.co', 'profe123')).body.token;
    const ajeno = await api('post', '/api/notas', otro).send({ estudiante_id: estado.hijo, fecha: '2026-09-17', detalle: [{ especialidad_id: 1, calificacion: 7 }] });
    expect(ajeno.status).toBe(403);
  });

  test('asistencia: registrar y corregir el mismo día no duplica filas', async () => {
    const base = { estudiante_id: estado.hijo, curso_id: estado.cursoId, fecha: '2026-09-15' };
    expect((await api('post', '/api/asistencias', estado.prof).send({ ...base, estado: 'presente' })).status).toBe(201);
    expect((await api('post', '/api/asistencias', estado.prof).send({ ...base, estado: 'no_presente' })).status).toBe(201);
    const lista = await api('get', `/api/asistencias?curso_id=${estado.cursoId}&fecha=2026-09-15`, estado.prof);
    expect(lista.body).toHaveLength(1);
    expect(lista.body[0]).toMatchObject({ estudiante_nombre: 'Santiago Pérez', estado: 'no_presente' });
    expect((await api('get', `/api/asistencias/estudiante/${estado.hijo}`, estado.acu)).body).toHaveLength(1);
    const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM asistencia');
    expect(n).toBe(1);
  });

  test('observaciones: las escribe el profesor y las lee el acudiente', async () => {
    const c = await api('post', '/api/observaciones', estado.prof).send({ estudiante_id: estado.hijo, descripcion: 'Llegó tarde al entrenamiento', gravedad: 'leve' });
    expect(c.status).toBe(201);
    const v = await api('get', `/api/observaciones/estudiante/${estado.hijo}`, estado.acu);
    expect(v.body[0]).toMatchObject({ descripcion: 'Llegó tarde al entrenamiento', autor_nombre: 'Carlos Ruiz' });
  });
});

describe('Reglas de negocio (triggers) a través de la API', () => {
  test('RN-001 cupo: el curso de 2 cupos no admite un tercer hijo (cupo reservado al inscribir)', async () => {
    const h2 = await api('post', '/api/acudientes/hijos', estado.acu2).send({ acepta_tratamiento_datos: true, nombre: 'Hijo Dos', documento: '2002222222', sexo: 'femenino', cumpleanos: nacido(14), curso_id: estado.cursoId });
    expect(h2.status).toBe(201);
    const h3 = await api('post', '/api/acudientes/hijos', estado.acu2).send({ acepta_tratamiento_datos: true, nombre: 'Hijo Tres', documento: '3003333333', sexo: 'femenino', cumpleanos: nacido(14), curso_id: estado.cursoId });
    expect(h3.status).toBe(400);
    expect(h3.body.error).toBe('El curso ya alcanzó su cupo máximo de estudiantes'); // tildes bien codificadas
  });

  test('RN-003 máximo 3 cursos por profesor', async () => {
    for (const g of ['102', '103']) {
      expect((await api('post', '/api/cursos', estado.admin).send({ categoria_id: estado.categoriaId, nombre_grupo: g, profesor_id: estado.profId })).status).toBe(201);
    }
    const cuarto = await api('post', '/api/cursos', estado.admin).send({ categoria_id: estado.categoriaId, nombre_grupo: '104', profesor_id: estado.profId });
    expect(cuarto.status).toBe(400);
    expect(cuarto.body.error).toBe('El profesor ya tiene asignados 3 grupos, el máximo permitido');
  });

  test('RN-004 no se inactiva un profesor con cursos', async () => {
    const r = await api('put', `/api/profesores/${estado.profId}`, estado.admin).send({ estado: 'inactivo' });
    expect(r.status).toBe(400);
    expect(r.body.error).toContain('tiene cursos asignados');
  });
});

describe('Webhook de la pasarela y mora', () => {
  const evento = (ref, status, centavos, id = 'WOMPI-TX-1') => {
    const e = {
      event: 'transaction.updated',
      data: { transaction: { id, status, amount_in_cents: centavos, reference: ref, payment_method_type: 'NEQUI' } },
      timestamp: 1700000000,
      signature: { properties: ['transaction.id', 'transaction.status', 'transaction.amount_in_cents'], checksum: '' }
    };
    e.signature.checksum = pasarela.checksumEvento(e, process.env.WOMPI_EVENTS_SECRET).toUpperCase();
    return e;
  };

  test('un evento APPROVED con firma y monto correctos acredita el pago', async () => {
    const p = await api('post', '/api/pagos', estado.admin).send({ estudiante_id: estado.hijo, tipo_pago_id: 3 }); // mensualidad (valor base 90000)
    expect(p.status).toBe(201);
    estado.pagoMens = p.body.pago_id;
    const c = await api('post', `/api/pagos/${estado.pagoMens}/checkout`, estado.acu).send({});
    const w = await api('post', '/api/pagos/webhook/wompi').send(evento(c.body.referencia, 'APPROVED', 9000000));
    expect(w.status).toBe(200);
    expect(w.body.estado).toBe('aprobada');
    const pagos = await api('get', `/api/pagos/estudiante/${estado.hijo}`, estado.acu);
    expect(pagos.body.find((x) => x.pago_id === estado.pagoMens)).toMatchObject({ estado: 'pagado', pagado: 90000, falta: 0 });
    const tx = await api('get', `/api/pagos/transaccion/${c.body.referencia}`, estado.acu);
    expect(tx.body.estado).toBe('aprobada');
  });

  test('un evento con firma inválida se rechaza y no acredita nada', async () => {
    const p = await api('post', '/api/pagos', estado.admin).send({ estudiante_id: estado.hijo, tipo_pago_id: 4 }); // uniforme
    const c = await api('post', `/api/pagos/${p.body.pago_id}/checkout`, estado.acu).send({});
    const malo = evento(c.body.referencia, 'APPROVED', 12000000);
    malo.signature.checksum = 'A'.repeat(64);
    const w = await api('post', '/api/pagos/webhook/wompi').send(malo);
    expect(w.status).toBe(401);
    expect((await api('get', `/api/pagos/transaccion/${c.body.referencia}`, estado.acu)).body.estado).toBe('pendiente');
  });

  test('un evento con monto distinto al solicitado queda como error y NO acredita', async () => {
    const [[{ pago_id }]] = await pool.query("SELECT pago_id FROM pago WHERE tipo_pago_id = 4 LIMIT 1");
    const c = await api('post', `/api/pagos/${pago_id}/checkout`, estado.acu).send({ monto: 50000 });
    const w = await api('post', '/api/pagos/webhook/wompi').send(evento(c.body.referencia, 'APPROVED', 1000000, 'WOMPI-TX-2')); // pagó $10.000, no $50.000
    expect(w.body.estado).toBe('error');
    const p = (await api('get', `/api/pagos/estudiante/${estado.hijo}`, estado.acu)).body.find((x) => x.pago_id === pago_id);
    expect(p.pagado).toBe(0);
  });

  test('un evento de una referencia desconocida se ignora sin error', async () => {
    const w = await api('post', '/api/pagos/webhook/wompi').send(evento('NO-EXISTE', 'APPROVED', 100));
    expect(w.status).toBe(200);
    expect(w.body.ignorado).toBe(true);
  });

  test('mora: una mensualidad vencida suspende la inscripción; al pagarla se reactiva', async () => {
    const p = await api('post', '/api/pagos', estado.admin).send({ estudiante_id: estado.hijo, tipo_pago_id: 3, monto: 90000, fecha_vencimiento: '2020-01-01' });
    expect((await marcarVencidos())).toBeGreaterThanOrEqual(1);

    const hijos = await api('get', '/api/acudientes/hijos', estado.acu);
    expect(hijos.body[0].estado_inscripcion).toBe('suspendida');
    expect(hijos.body[0].acceso).toMatchObject({ activo: false, situacion: 'MORA' });
    expect((await api('get', `/api/notas/estudiante/${estado.hijo}`, estado.acu)).status).toBe(403);
    expect((await login('1001234567@estudiante.escuelafutbol.local', '1001234567')).status).toBe(403);

    const m = await api('post', `/api/pagos/${p.body.pago_id}/manual`, estado.admin).send({ metodo: 'consignación' });
    expect(m.status).toBe(201);
    const despues = await api('get', '/api/acudientes/hijos', estado.acu);
    expect(despues.body[0].estado_inscripcion).toBe('activa');
    expect((await api('get', `/api/notas/estudiante/${estado.hijo}`, estado.acu)).status).toBe(200);
  });
});

describe('Noticias, canchas y horarios', () => {
  test('noticias: lectura pública solo de las vigentes; escribir exige administrador', async () => {
    await api('post', '/api/noticias', estado.admin).send({ titulo: 'Torneo interno', cuerpo: 'Este sábado.', categoria: 'Deportivo', recursos: ['https://ejemplo.co/a.pdf'] });
    await api('post', '/api/noticias', estado.admin).send({ titulo: 'Aviso vencido', cuerpo: 'Ya pasó.', fecha_fin: '2020-01-01 00:00:00' });

    const publico = await api('get', '/api/noticias');
    expect(publico.status).toBe(200);
    expect(publico.body.map((n) => n.titulo)).toEqual(['Torneo interno']);
    expect(publico.body[0].recursos).toEqual(['https://ejemplo.co/a.pdf']);

    const admin = await api('get', '/api/noticias', estado.admin);
    expect(admin.body).toHaveLength(2);

    expect((await api('post', '/api/noticias').send({ titulo: 'x', cuerpo: 'y' })).status).toBe(401);
    expect((await api('post', '/api/noticias', estado.acu).send({ titulo: 'x', cuerpo: 'y' })).status).toBe(403);
  });

  test('horario con cancha y excepción: el horario efectivo avisa la reprogramación', async () => {
    const campo = await api('post', '/api/campos', estado.admin).send({ nombre: 'Cancha Principal', ubicacion: 'Calle 1 #2-3' });
    expect(campo.status).toBe(201);
    const h = await api('post', '/api/horarios', estado.admin).send({ curso_id: estado.cursoId, dia_semana: 'sabado', hora_inicio: '08:00', hora_fin: '10:00', campo_id: campo.body.campo_id });
    expect(h.status).toBe(201);
    const manana = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const ex = await api('post', '/api/horarios/excepciones', estado.admin).send({ horario_id: h.body.horario_id, fecha_original: manana, tipo: 'cancelado', motivo: 'Lluvia' });
    expect(ex.status).toBe(201);

    const ef = await api('get', `/api/horarios/curso/${estado.cursoId}/efectivo`, estado.acu);
    expect(ef.body[0]).toMatchObject({ dia_semana: 'sabado', hora_inicio: '08:00', lugar: 'Cancha Principal', estado_sesion: 'cancelado', motivo: 'Lluvia' });
  });
});

describe('Borrado y consistencia', () => {
  test('al eliminar un estudiante se eliminan en cascada su inscripción, pagos y notas', async () => {
    expect((await api('delete', `/api/estudiantes/${estado.hijo}`, estado.admin)).status).toBe(200);
    const [[{ n }]] = await pool.query('SELECT (SELECT COUNT(*) FROM inscripcion WHERE estudiante_id = ?) + (SELECT COUNT(*) FROM nota) + (SELECT COUNT(*) FROM transaccion_pago) AS n', [estado.hijo]);
    expect(n).toBe(0);
  });
});
