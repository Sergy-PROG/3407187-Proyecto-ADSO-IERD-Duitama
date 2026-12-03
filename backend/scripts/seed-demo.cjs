// Datos de DEMOSTRACIÓN coherentes para las capturas del manual y la sustentación.
//   node scripts/seed-demo.cjs          (si ya se sembró, no hace nada)
// Deja un acudiente con 3 hijos en estados distintos (nada pagado, abono parcial y activo con notas),
// otra familia en mora, un usuario suspendido y una advertencia. Todo con datos ficticios.
// ¡NO lo ejecutes en la base de producción!
require('dotenv').config({ quiet: true });
const bcrypt = require('bcryptjs');
const pool = require('../config/database.cjs');
const { crearUsuarioEstudiante, inscribir } = require('../services/estudiantes.cjs');
const { crearObligacionesIniciales } = require('../services/pagos.cjs');
const { POLITICAS_VERSION } = require('../config/politicas.cjs');

const CLAVE = 'Demo2026!';
const anioNac = (edad) => `${new Date().getFullYear() - edad}-03-15`;

async function usuario(conn, d) {
  const [r] = await conn.query(
    `INSERT INTO usuario (nombre, email, contrasena, rol, sexo, telefono, cumpleanos, parentesco, apodo, politicas_version, politicas_aceptadas_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
    [d.nombre, d.email, await bcrypt.hash(CLAVE, 10), d.rol, d.sexo, d.telefono || null, d.cumpleanos || null,
      d.rol === 'acudiente' ? d.parentesco : null, d.apodo || null, POLITICAS_VERSION]);
  return r.insertId;
}

// Pagos aprobados (simulados) para un pago de la inscripción
async function pagar(conn, pagoId, usuarioId, monto, ref) {
  await conn.query(
    "INSERT INTO transaccion_pago (pago_id, usuario_id, monto, estado, pasarela, referencia, metodo) VALUES (?, ?, ?, 'aprobada', 'simulada', ?, 'DEMO')",
    [pagoId, usuarioId, monto, ref]);
}
async function pagarTodo(conn, inscripcionId, usuarioId, prefijo) {
  const [pagos] = await conn.query('SELECT pago_id, monto FROM pago WHERE inscripcion_id = ?', [inscripcionId]);
  for (const p of pagos) await pagar(conn, p.pago_id, usuarioId, p.monto, `${prefijo}-${p.pago_id}`);
}

async function hijo(conn, acudienteId, datos, cursoId) {
  const estudianteId = await crearUsuarioEstudiante(conn, { ...datos, autorizado: true });
  await conn.query('INSERT INTO estudiante_acudiente (acudiente_id, estudiante_id, activo, principal) VALUES (?, ?, TRUE, TRUE)', [acudienteId, estudianteId]);
  const inscripcionId = await inscribir(conn, estudianteId, cursoId, 'pendiente');
  await crearObligacionesIniciales(conn, inscripcionId);
  return { estudianteId, inscripcionId };
}

async function sembrar(db = pool) {
  const [[ya]] = await db.query("SELECT COUNT(*) AS n FROM usuario WHERE email = 'acudiente.demo@escuela.com'");
  if (ya.n > 0) return { ya: true };

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // Administrador (si no hay ninguno)
    let [[admin]] = await conn.query("SELECT id FROM usuario WHERE rol = 'administrador' ORDER BY id LIMIT 1");
    if (!admin) admin = { id: await usuario(conn, { nombre: 'Administrador Demo', email: 'admin.demo@escuela.com', rol: 'administrador', sexo: 'masculino' }) };

    // Catálogos
    const cats = {};
    for (const [nombre, min, max] of [['Infantil', 8, 10], ['Prejuvenil', 11, 13], ['Juvenil', 14, 17]]) {
      const [[e]] = await conn.query('SELECT categoria_id FROM categoria WHERE nombre = ?', [nombre]);
      cats[nombre] = e ? e.categoria_id : (await conn.query('INSERT INTO categoria (nombre, edad_minima, edad_maxima) VALUES (?, ?, ?)', [nombre, min, max]))[0].insertId;
    }
    const campo1 = (await conn.query("INSERT INTO campo (nombre, ubicacion) VALUES ('Cancha Sintética Principal', 'Calle 10 # 15-20, Duitama')"))[0].insertId;
    const campo2 = (await conn.query("INSERT INTO campo (nombre, ubicacion) VALUES ('Cancha Auxiliar', 'Carrera 12 # 8-30, Duitama')"))[0].insertId;

    const profe1 = await usuario(conn, { nombre: 'Carlos Ruiz', email: 'carlos.demo@escuela.com', rol: 'profesor', sexo: 'masculino', telefono: '3105551111' });
    const profe2 = await usuario(conn, { nombre: 'Marcela Torres', email: 'marcela.demo@escuela.com', rol: 'profesor', sexo: 'femenino', telefono: '3105552222' });
    for (const [p, esp] of [[profe1, [1, 2, 3]], [profe2, [1, 4, 5]]]) {
      for (const e of esp) await conn.query('INSERT INTO profesor_especialidad (profesor_id, especialidad_id) VALUES (?, ?)', [p, e]);
    }

    const curso = async (cat, grupo, profe, cupo) => (await conn.query(
      'INSERT INTO curso (categoria_id, nombre_grupo, profesor_id, cupo_maximo) VALUES (?, ?, ?, ?)', [cats[cat], grupo, profe, cupo]))[0].insertId;
    const cInfantil = await curso('Infantil', '101', profe1, 20);
    const cPrejuvenil = await curso('Prejuvenil', '201', profe2, 20);
    const cJuvenil = await curso('Juvenil', '301', profe1, 20);
    for (const [c, dias, campo] of [[cInfantil, ['martes', 'jueves'], campo1], [cPrejuvenil, ['lunes', 'miercoles'], campo2], [cJuvenil, ['martes', 'sabado'], campo1]]) {
      for (const d of dias) await conn.query('INSERT INTO horario (curso_id, dia_semana, hora_inicio, hora_fin, campo_id) VALUES (?, ?, ?, ?, ?)', [c, d, '16:00', '18:00', campo]);
    }

    // Familia 1: tres hijos en tres estados distintos
    const laura = await usuario(conn, { nombre: 'Laura Gómez', email: 'acudiente.demo@escuela.com', rol: 'acudiente', sexo: 'femenino', telefono: '3001112233', parentesco: 'Madre', apodo: 'Lau' });
    await hijo(conn, laura, { nombre: 'Santiago Pérez', documento: '1000000001', sexo: 'masculino', cumpleanos: anioNac(12) }, cPrejuvenil); // nada pagado
    const valentina = await hijo(conn, laura, { nombre: 'Valentina Pérez', documento: '1000000002', sexo: 'femenino', cumpleanos: anioNac(9), eps: 'Sanitas' }, cInfantil);
    const [[pInsc]] = await conn.query('SELECT pago_id FROM pago WHERE inscripcion_id = ? ORDER BY pago_id LIMIT 1', [valentina.inscripcionId]);
    await pagar(conn, pInsc.pago_id, laura, 30000, 'DEMO-ABONO-1');                                                                        // abono parcial
    const mateo = await hijo(conn, laura, { nombre: 'Mateo Pérez', documento: '1000000003', sexo: 'masculino', cumpleanos: anioNac(15), eps: 'Nueva EPS' }, cJuvenil);
    await pagarTodo(conn, mateo.inscripcionId, laura, 'DEMO-MATEO');                                                                       // todo pagado → activo

    // Vida deportiva de Mateo (ya activo)
    const notas = [[1, 8.5], [2, 9.0], [3, 7.5]];
    for (const [dias, base] of [[21, 0], [7, 0.5]]) {
      for (const [esp, cal] of notas) {
        await conn.query('INSERT INTO nota (inscripcion_id, profesor_id, especialidad_id, calificacion, fecha) VALUES (?, ?, ?, ?, CURDATE() - INTERVAL ? DAY)',
          [mateo.inscripcionId, profe1, esp, Math.min(10, cal + base), dias]);
      }
    }
    for (const [dias, estado] of [[14, 'presente'], [10, 'presente'], [7, 'no_presente'], [3, 'justificado']]) {
      const [a] = await conn.query('INSERT INTO asistencia (curso_id, profesor_id, fecha) VALUES (?, ?, CURDATE() - INTERVAL ? DAY)', [cJuvenil, profe1, dias]);
      await conn.query('INSERT INTO detalle_asistencia (asistencia_id, inscripcion_id, estado) VALUES (?, ?, ?)', [a.insertId, mateo.inscripcionId, estado]);
    }
    await conn.query("INSERT INTO observacion (estudiante_id, autor_id, descripcion, gravedad) VALUES (?, ?, 'Muy buena actitud en el entrenamiento; debe mejorar el pase corto.', 'leve')", [mateo.estudianteId, profe1]);

    // Familia 2: al día en inscripción/matrícula pero con una mensualidad VENCIDA → suspendida por mora
    const jorge = await usuario(conn, { nombre: 'Jorge Ramírez', email: 'acudiente2.demo@escuela.com', rol: 'acudiente', sexo: 'masculino', telefono: '3002223344', parentesco: 'Padre' });
    const camila = await hijo(conn, jorge, { nombre: 'Camila Ramírez', documento: '1000000004', sexo: 'femenino', cumpleanos: anioNac(11) }, cPrejuvenil);
    await pagarTodo(conn, camila.inscripcionId, jorge, 'DEMO-CAMILA');
    await conn.query("INSERT INTO pago (inscripcion_id, tipo_pago_id, monto, estado, fecha_vencimiento) VALUES (?, 3, 90000, 'vencido', CURDATE() - INTERVAL 10 DAY)", [camila.inscripcionId]);

    // Módulo de sanciones: una advertencia y una suspensión vigente
    const [[n05]] = await conn.query("SELECT norma_id FROM norma WHERE codigo = 'N-05'");
    const [[n02]] = await conn.query("SELECT norma_id FROM norma WHERE codigo = 'N-02'");
    await conn.query("INSERT INTO sancion (usuario_id, norma_id, tipo, motivo, creada_por) VALUES (?, ?, 'advertencia', 'Escribió en una observación el diagnóstico médico de un estudiante, dato innecesario para la formación deportiva.', ?)", [profe2, n05.norma_id, admin.id]);
    const pedro = await usuario(conn, { nombre: 'Pedro Castillo', email: 'suspendido.demo@escuela.com', rol: 'acudiente', sexo: 'masculino', telefono: '3003334455', parentesco: 'Tío' });
    await conn.query("INSERT INTO sancion (usuario_id, norma_id, tipo, motivo, creada_por, fecha_fin) VALUES (?, ?, 'suspension_temporal', 'Intentó consultar la información de pagos de un estudiante que no es su sobrino cambiando el identificador en la dirección.', ?, DATE_ADD(NOW(), INTERVAL 15 DAY))", [pedro, n02.norma_id, admin.id]);

    // Noticias
    await conn.query("INSERT INTO publicacion (titulo, cuerpo, categoria, autor_id) VALUES ('Inician las inscripciones del segundo semestre', 'Ya están abiertas las inscripciones. Registra a tu hijo desde tu cuenta de acudiente y paga en línea.', 'Anuncios', ?)", [admin.id]);
    await conn.query("INSERT INTO publicacion (titulo, cuerpo, categoria, autor_id) VALUES ('Torneo interno de fin de año', 'El torneo interno será el último sábado del mes en la Cancha Sintética Principal. ¡Los esperamos!', 'Torneos', ?)", [admin.id]);

    await conn.commit();
    return {
      ya: false,
      credenciales: [
        ['Acudiente (3 hijos, 3 estados)', 'acudiente.demo@escuela.com', CLAVE],
        ['Acudiente en mora', 'acudiente2.demo@escuela.com', CLAVE],
        ['Acudiente SUSPENDIDO', 'suspendido.demo@escuela.com', CLAVE],
        ['Profesor', 'carlos.demo@escuela.com', CLAVE],
        ['Profesor (con advertencia)', 'marcela.demo@escuela.com', CLAVE],
        ['Estudiante activo (Mateo)', '1000000003@estudiante.escuelafutbol.local', '1000000003'],
        ['Estudiante bloqueado por pago (Santiago)', '1000000001@estudiante.escuelafutbol.local', '1000000001']
      ]
    };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

module.exports = { sembrar, CLAVE };

if (require.main === module) {
  sembrar()
    .then((r) => {
      if (r.ya) return console.log('Los datos de demostración ya estaban sembrados. No se hizo nada.');
      console.log('Datos de demostración creados. Credenciales:\n');
      for (const [rol, email, clave] of r.credenciales) console.log(`  ${rol.padEnd(42)} ${email.padEnd(46)} ${clave}`);
      console.log('\n(El administrador es el que tengas; si no había ninguno: admin.demo@escuela.com / ' + CLAVE + ')');
    })
    .catch((e) => { console.error('Error sembrando:', e.message); process.exitCode = 1; })
    .finally(() => pool.end());
}
