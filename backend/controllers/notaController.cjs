const pool = require('../config/database.cjs');
const { HttpError, responderError } = require('../utils/http.cjs');
const { parseJSON, esFechaISO } = require('../utils/helpers.cjs');
const { inscripcionVigente } = require('../services/acceso.cjs');

// Una "evaluación" agrupa las filas de nota de una misma inscripción, fecha y
// profesor; el detalle trae cada especialidad con su calificación y su
// desempeño (Excelente/Bueno/...) según los rangos del catálogo.
const SELECT_EVALUACIONES = `
  SELECT MIN(n.nota_id) AS nota_id, n.fecha, i.estudiante_id, ue.nombre AS estudiante_nombre,
         n.profesor_id, up.nombre AS profesor_nombre,
         JSON_ARRAYAGG(JSON_OBJECT(
           'especialidad_id', n.especialidad_id, 'especialidad', e.nombre,
           'calificacion', n.calificacion, 'desempeno', d.nombre)) AS detalle
  FROM nota n
  JOIN inscripcion i ON i.inscripcion_id = n.inscripcion_id
  JOIN usuario ue ON ue.id = i.estudiante_id
  JOIN usuario up ON up.id = n.profesor_id
  JOIN especialidad e ON e.especialidad_id = n.especialidad_id
  LEFT JOIN desempeno d ON n.calificacion BETWEEN d.punto_min AND d.punto_max`;
const GROUP_EVALUACIONES = 'GROUP BY n.inscripcion_id, n.fecha, n.profesor_id, i.estudiante_id, ue.nombre, up.nombre';

const consultar = async (where, params) => {
  const [rows] = await pool.query(
    `${SELECT_EVALUACIONES} WHERE ${where} ${GROUP_EVALUACIONES} ORDER BY n.fecha DESC, MIN(n.nota_id) DESC`, params);
  return rows.map((r) => ({ ...r, detalle: parseJSON(r.detalle).map((d) => ({ ...d, calificacion: Number(d.calificacion) })) }));
};

// Protegido por accesoEstudiante: propio / acudiente vinculado con pagos al día / staff.
const getNotasByEstudiante = async (req, res) => {
  try {
    res.json(await consultar('i.estudiante_id = ?', [req.params.estudianteId]));
  } catch (error) { responderError(res, error, 'getNotasByEstudiante'); }
};

const getNotasByCurso = async (req, res) => {
  try {
    const cursoId = Number(req.query.curso_id);
    if (!cursoId) throw new HttpError(400, 'curso_id es requerido');
    if (req.userRole === 'profesor') {
      const [c] = await pool.query('SELECT profesor_id FROM curso WHERE curso_id = ?', [cursoId]);
      if (!c.length || c[0].profesor_id !== req.userId) throw new HttpError(403, 'Solo puedes consultar tus propios cursos');
    }
    res.json(await consultar('i.curso_id = ?', [cursoId]));
  } catch (error) { responderError(res, error, 'getNotasByCurso'); }
};

// body: { estudiante_id, fecha, profesor_id?, detalle: [{ especialidad_id, calificacion }] }
// Se guarda una fila por especialidad calificada, sobre la inscripción ACTIVA del estudiante.
const createNota = async (req, res) => {
  try {
    const estudianteId = Number(req.body.estudiante_id);
    const { fecha, detalle } = req.body;
    if (!estudianteId || !esFechaISO(fecha)) throw new HttpError(400, 'estudiante_id y una fecha válida (AAAA-MM-DD) son obligatorios');
    if (!Array.isArray(detalle) || !detalle.length) throw new HttpError(400, 'Debe incluir al menos una especialidad calificada en "detalle"');
    const ids = detalle.map((d) => Number(d.especialidad_id));
    if (new Set(ids).size !== ids.length) throw new HttpError(400, 'No puedes calificar dos veces la misma especialidad');
    for (const d of detalle) {
      const c = Number(d.calificacion);
      if (!Number.isFinite(c) || c < 0 || c > 10) throw new HttpError(400, 'Las calificaciones deben estar entre 0 y 10');
    }

    const insc = await inscripcionVigente(estudianteId);
    if (!insc || insc.estado !== 'activa') throw new HttpError(409, 'El estudiante no tiene una inscripción activa');

    const [curso] = await pool.query('SELECT profesor_id FROM curso WHERE curso_id = ?', [insc.curso_id]);
    if (req.userRole === 'profesor' && curso[0].profesor_id !== req.userId) {
      throw new HttpError(403, 'Solo puedes calificar a estudiantes de tus cursos');
    }
    const profesorId = req.userRole === 'profesor' ? req.userId : Number(req.body.profesor_id) || curso[0].profesor_id || req.userId;

    try {
      await pool.query(
        'INSERT INTO nota (inscripcion_id, profesor_id, especialidad_id, calificacion, fecha) VALUES ?',
        [detalle.map((d) => [insc.inscripcion_id, profesorId, Number(d.especialidad_id), Number(d.calificacion), fecha])]);
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'Ya existe una calificación de esa especialidad para ese estudiante en esa fecha');
      throw e;
    }

    const [creada] = await consultar('n.inscripcion_id = ? AND n.fecha = ? AND n.profesor_id = ?', [insc.inscripcion_id, fecha, profesorId]);
    res.status(201).json(creada);
  } catch (error) { responderError(res, error, 'createNota'); }
};

// Borra la evaluación completa a la que pertenece la fila indicada.
const deleteNota = async (req, res) => {
  try {
    const [fila] = await pool.query('SELECT inscripcion_id, fecha, profesor_id FROM nota WHERE nota_id = ?', [req.params.id]);
    if (!fila.length) throw new HttpError(404, 'Nota no encontrada');
    if (req.userRole === 'profesor' && fila[0].profesor_id !== req.userId) throw new HttpError(403, 'Solo puedes eliminar tus propias notas');
    await pool.query('DELETE FROM nota WHERE inscripcion_id = ? AND fecha = ? AND profesor_id = ?',
      [fila[0].inscripcion_id, fila[0].fecha, fila[0].profesor_id]);
    res.json({ success: true });
  } catch (error) { responderError(res, error, 'deleteNota'); }
};

module.exports = { getNotasByEstudiante, getNotasByCurso, createNota, deleteNota };
