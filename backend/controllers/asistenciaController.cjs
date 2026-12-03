const pool = require('../config/database.cjs');
const { HttpError, responderError } = require('../utils/http.cjs');
const { esFechaISO } = require('../utils/helpers.cjs');

const ESTADOS = ['presente', 'no_presente', 'justificado'];

const SELECT_ASISTENCIA = `
  SELECT a.asistencia_id, a.fecha, a.curso_id, c.nombre_grupo, i.estudiante_id, ue.nombre AS estudiante_nombre, d.estado
  FROM asistencia a
  JOIN detalle_asistencia d ON d.asistencia_id = a.asistencia_id
  JOIN inscripcion i ON i.inscripcion_id = d.inscripcion_id
  JOIN usuario ue ON ue.id = i.estudiante_id
  JOIN curso c ON c.curso_id = a.curso_id`;

const getAsistencias = async (req, res) => {
  try {
    const { curso_id, fecha } = req.query;
    const clausulas = [];
    const params = [];
    if (req.userRole === 'profesor') { clausulas.push('c.profesor_id = ?'); params.push(req.userId); }
    if (curso_id) { clausulas.push('a.curso_id = ?'); params.push(curso_id); }
    if (fecha) { clausulas.push('a.fecha = ?'); params.push(fecha); }
    const [rows] = await pool.query(
      `${SELECT_ASISTENCIA} ${clausulas.length ? 'WHERE ' + clausulas.join(' AND ') : ''} ORDER BY a.fecha DESC, ue.nombre`, params);
    res.json(rows);
  } catch (error) { responderError(res, error, 'getAsistencias'); }
};

// Protegido por accesoEstudiante en la ruta.
const getAsistenciasByEstudiante = async (req, res) => {
  try {
    const [rows] = await pool.query(`${SELECT_ASISTENCIA} WHERE i.estudiante_id = ? ORDER BY a.fecha DESC`, [req.params.estudianteId]);
    res.json(rows);
  } catch (error) { responderError(res, error, 'getAsistenciasByEstudiante'); }
};

// Registra o corrige (upsert) la asistencia de un estudiante en una sesión.
// El encabezado (curso + fecha) se crea una sola vez; cada estudiante es una fila de detalle.
const registrarAsistencia = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const estudianteId = Number(req.body.estudiante_id);
    const cursoId = Number(req.body.curso_id);
    const { fecha, estado } = req.body;
    if (!estudianteId || !cursoId || !esFechaISO(fecha) || !ESTADOS.includes(estado)) {
      throw new HttpError(400, 'estudiante_id, curso_id, fecha (AAAA-MM-DD) y un estado válido son obligatorios');
    }

    const [curso] = await conn.query('SELECT profesor_id FROM curso WHERE curso_id = ?', [cursoId]);
    if (!curso.length) throw new HttpError(404, 'Curso no encontrado');
    if (req.userRole === 'profesor' && curso[0].profesor_id !== req.userId) throw new HttpError(403, 'Solo puedes tomar asistencia en tus cursos');

    const [insc] = await conn.query(
      "SELECT inscripcion_id FROM inscripcion WHERE estudiante_id = ? AND curso_id = ? AND estado = 'activa' LIMIT 1", [estudianteId, cursoId]);
    if (!insc.length) throw new HttpError(409, 'El estudiante no tiene una inscripción activa en ese curso');

    await conn.beginTransaction();
    const [enc] = await conn.query(
      'INSERT INTO asistencia (curso_id, profesor_id, fecha) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE asistencia_id = LAST_INSERT_ID(asistencia_id)',
      [cursoId, req.userId, fecha]);
    await conn.query(
      'INSERT INTO detalle_asistencia (asistencia_id, inscripcion_id, estado) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE estado = VALUES(estado)',
      [enc.insertId, insc[0].inscripcion_id, estado]);
    await conn.commit();

    const [rows] = await pool.query(`${SELECT_ASISTENCIA} WHERE a.asistencia_id = ? AND i.estudiante_id = ?`, [enc.insertId, estudianteId]);
    res.status(201).json(rows[0]);
  } catch (error) {
    await conn.rollback();
    responderError(res, error, 'registrarAsistencia');
  } finally { conn.release(); }
};

module.exports = { getAsistencias, getAsistenciasByEstudiante, registrarAsistencia };
