const pool = require('../config/database.cjs');
const { HttpError, responderError } = require('../utils/http.cjs');
const { calcularEdad } = require('../utils/helpers.cjs');
const { situacionEstudiante } = require('../services/acceso.cjs');
const { crearObligacionesIniciales } = require('../services/pagos.cjs');
const {
  validarDatosEstudiante, crearUsuarioEstudiante, inscribir, cursoConCategoria, validarEdadParaCurso
} = require('../services/estudiantes.cjs');

// Arma la ficha de un hijo para el panel: datos, curso, y su situación de
// acceso (por qué puede o no entrar y cuánto falta pagar).
async function armarHijo(fila) {
  const s = await situacionEstudiante(fila.estudiante_id);
  return {
    estudiante_id: fila.estudiante_id,
    estudiante_nombre: fila.estudiante_nombre,
    documento: fila.documento,
    sexo: fila.sexo,
    foto: fila.foto,
    edad: calcularEdad(fila.cumpleanos),
    principal: Boolean(fila.principal),
    inscripcion_id: s.inscripcion?.inscripcion_id ?? null,
    curso_id: s.inscripcion?.curso_id ?? null,
    grupo: s.inscripcion?.nombre_grupo ?? null,
    categoria: s.inscripcion?.categoria_nombre ?? null,
    estado_inscripcion: s.inscripcion?.estado ?? null,
    acceso: { activo: s.activo, situacion: s.situacion, mensaje: s.mensaje, siguiente_pago: s.siguiente_pago },
    resumen_pagos: s.resumen
  };
}

const FILAS_HIJOS = `
  SELECT ea.estudiante_id, ea.principal, u.nombre AS estudiante_nombre, u.documento, u.sexo, u.cumpleanos, u.foto
  FROM estudiante_acudiente ea JOIN usuario u ON u.id = ea.estudiante_id
  WHERE ea.acudiente_id = ? AND ea.activo = TRUE ORDER BY u.nombre`;

// El acudiente ve sus hijos; el staff puede consultar los de cualquier acudiente.
const getHijos = async (req, res) => {
  try {
    const acudienteId = req.userRole === 'acudiente' ? req.userId : req.params.acudienteId;
    if (!acudienteId) throw new HttpError(400, 'Falta el id del acudiente');
    const [filas] = await pool.query(FILAS_HIJOS, [acudienteId]);
    res.json(await Promise.all(filas.map(armarHijo)));
  } catch (error) { responderError(res, error, 'getHijos'); }
};

// Botón "+": registra a un hijo. En UNA transacción: crea su usuario, lo
// vincula al acudiente, crea su inscripción 'pendiente' (reserva cupo) y
// genera las obligaciones de cobro (inscripción y matrícula).
const agregarHijo = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { nombre, documento, sexo, cumpleanos, eps, curso_id } = req.body;
    validarDatosEstudiante({ nombre, documento, sexo, cumpleanos });
    // Los datos de un menor los autoriza su representante legal (Ley 1581 de 2012)
    if (req.body.acepta_tratamiento_datos !== true) {
      throw new HttpError(400, 'Debes autorizar el tratamiento de los datos de tu hijo/a según la política de privacidad');
    }
    if (!cumpleanos) throw new HttpError(400, 'La fecha de nacimiento es obligatoria');
    if (!curso_id) throw new HttpError(400, 'Selecciona el curso');

    await conn.beginTransaction();
    const curso = await cursoConCategoria(conn, curso_id);
    validarEdadParaCurso(cumpleanos, curso);

    const estudianteId = await crearUsuarioEstudiante(conn, { nombre, documento, sexo, cumpleanos, eps, autorizado: true });
    await conn.query('INSERT INTO estudiante_acudiente (acudiente_id, estudiante_id, activo, principal) VALUES (?, ?, TRUE, TRUE)', [req.userId, estudianteId]);
    const inscripcionId = await inscribir(conn, estudianteId, curso.curso_id, 'pendiente'); // el trigger valida el cupo
    await crearObligacionesIniciales(conn, inscripcionId);
    await conn.commit();

    const [filas] = await pool.query(
      `SELECT ea.estudiante_id, ea.principal, u.nombre AS estudiante_nombre, u.documento, u.sexo, u.cumpleanos, u.foto
       FROM estudiante_acudiente ea JOIN usuario u ON u.id = ea.estudiante_id WHERE ea.acudiente_id = ? AND ea.estudiante_id = ?`,
      [req.userId, estudianteId]);
    res.status(201).json(await armarHijo(filas[0]));
  } catch (error) {
    await conn.rollback();
    responderError(res, error, 'agregarHijo');
  } finally { conn.release(); }
};

// Staff: vincula a un acudiente existente con un estudiante existente
// (ej. el segundo padre). No es autoservicio para evitar que alguien se
// vincule a un niño ajeno solo con su documento.
const linkAcudiente = async (req, res) => {
  try {
    const { acudiente_id, estudiante_id, principal } = req.body;
    if (!acudiente_id || !estudiante_id) throw new HttpError(400, 'acudiente_id y estudiante_id son obligatorios');
    const [r] = await pool.query(
      `SELECT (SELECT rol FROM usuario WHERE id = ?) AS rol_a, (SELECT rol FROM usuario WHERE id = ?) AS rol_e`, [acudiente_id, estudiante_id]);
    if (r[0].rol_a !== 'acudiente' || r[0].rol_e !== 'estudiante') throw new HttpError(400, 'Los usuarios indicados no son un acudiente y un estudiante');
    const [existe] = await pool.query('SELECT 1 FROM estudiante_acudiente WHERE acudiente_id = ? AND estudiante_id = ?', [acudiente_id, estudiante_id]);
    if (existe.length) throw new HttpError(409, 'Ese acudiente ya está vinculado a ese estudiante');
    await pool.query('INSERT INTO estudiante_acudiente (acudiente_id, estudiante_id, activo, principal) VALUES (?, ?, TRUE, ?)', [acudiente_id, estudiante_id, Boolean(principal)]);
    res.status(201).json({ success: true });
  } catch (error) { responderError(res, error, 'linkAcudiente'); }
};

const unlinkAcudiente = async (req, res) => {
  try {
    await pool.query('DELETE FROM estudiante_acudiente WHERE acudiente_id = ? AND estudiante_id = ?', [req.params.acudienteId, req.params.estudianteId]);
    res.json({ success: true });
  } catch (error) { responderError(res, error, 'unlinkAcudiente'); }
};

module.exports = { getHijos, agregarHijo, linkAcudiente, unlinkAcudiente };
