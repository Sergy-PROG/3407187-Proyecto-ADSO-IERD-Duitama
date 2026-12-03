const pool = require('../config/database.cjs');
const { HttpError, responderError } = require('../utils/http.cjs');

const DIAS = "FIELD(h.dia_semana, 'lunes','martes','miercoles','jueves','viernes','sabado','domingo')";
const hhmm = (t) => (t ? String(t).slice(0, 5) : t);

const getHorariosByCurso = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT h.horario_id, h.curso_id, h.dia_semana, h.hora_inicio, h.hora_fin, h.campo_id, c.nombre AS lugar
       FROM horario h LEFT JOIN campo c ON c.campo_id = h.campo_id
       WHERE h.curso_id = ? ORDER BY ${DIAS}, h.hora_inicio`, [req.params.cursoId]);
    res.json(rows.map((h) => ({ ...h, hora_inicio: hhmm(h.hora_inicio), hora_fin: hhmm(h.hora_fin) })));
  } catch (error) { responderError(res, error, 'getHorariosByCurso'); }
};

// Horario real: el semanal más la PRÓXIMA excepción (cancelación o
// reprogramación) de cada franja, si existe.
const getHorarioEfectivo = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT h.horario_id, h.curso_id, h.dia_semana, h.hora_inicio, h.hora_fin, h.campo_id, c.nombre AS lugar,
              he.tipo AS tipo_excepcion, he.fecha_original, he.fecha_nueva, he.hora_inicio_nueva, he.hora_fin_nueva,
              cn.nombre AS lugar_nuevo, he.motivo
       FROM horario h
       LEFT JOIN campo c ON c.campo_id = h.campo_id
       LEFT JOIN horario_excepcion he ON he.horario_id = h.horario_id AND he.fecha_original = (
            SELECT MIN(x.fecha_original) FROM horario_excepcion x
             WHERE x.horario_id = h.horario_id AND x.fecha_original >= CURRENT_DATE)
       LEFT JOIN campo cn ON cn.campo_id = he.campo_nuevo_id
       WHERE h.curso_id = ? ORDER BY ${DIAS}, h.hora_inicio`, [req.params.cursoId]);
    res.json(rows.map((h) => ({
      ...h, hora_inicio: hhmm(h.hora_inicio), hora_fin: hhmm(h.hora_fin),
      hora_inicio_nueva: hhmm(h.hora_inicio_nueva), hora_fin_nueva: hhmm(h.hora_fin_nueva),
      estado_sesion: h.tipo_excepcion || 'normal'
    })));
  } catch (error) { responderError(res, error, 'getHorarioEfectivo'); }
};

const createHorario = async (req, res) => {
  try {
    const { curso_id, dia_semana, hora_inicio, hora_fin, campo_id } = req.body;
    if (!curso_id || !dia_semana || !hora_inicio || !hora_fin) throw new HttpError(400, 'curso_id, dia_semana, hora_inicio y hora_fin son obligatorios');
    const [r] = await pool.query(
      'INSERT INTO horario (curso_id, dia_semana, hora_inicio, hora_fin, campo_id) VALUES (?, ?, ?, ?, ?)',
      [curso_id, dia_semana, hora_inicio, hora_fin, campo_id || null]);
    const [rows] = await pool.query('SELECT * FROM horario WHERE horario_id = ?', [r.insertId]);
    res.status(201).json(rows[0]);
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Ese curso ya tiene una franja en ese día y hora' });
    responderError(res, error, 'createHorario');
  }
};

const updateHorario = async (req, res) => {
  try {
    const { dia_semana, hora_inicio, hora_fin, campo_id } = req.body;
    const [r] = await pool.query(
      'UPDATE horario SET dia_semana = COALESCE(?, dia_semana), hora_inicio = COALESCE(?, hora_inicio), hora_fin = COALESCE(?, hora_fin), campo_id = ? WHERE horario_id = ?',
      [dia_semana || null, hora_inicio || null, hora_fin || null, campo_id || null, req.params.id]);
    if (!r.affectedRows) throw new HttpError(404, 'Horario no encontrado');
    const [rows] = await pool.query('SELECT * FROM horario WHERE horario_id = ?', [req.params.id]);
    res.json(rows[0]);
  } catch (error) { responderError(res, error, 'updateHorario'); }
};

const deleteHorario = async (req, res) => {
  try {
    await pool.query('DELETE FROM horario WHERE horario_id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (error) { responderError(res, error, 'deleteHorario'); }
};

const createExcepcion = async (req, res) => {
  try {
    const { horario_id, fecha_original, tipo, fecha_nueva, hora_inicio_nueva, hora_fin_nueva, campo_nuevo_id, profesor_sustituto_id, motivo } = req.body;
    if (!horario_id || !fecha_original || !['cancelado', 'reprogramado'].includes(tipo)) throw new HttpError(400, 'horario_id, fecha_original y un tipo válido son obligatorios');
    const [r] = await pool.query(
      `INSERT INTO horario_excepcion (horario_id, fecha_original, tipo, fecha_nueva, hora_inicio_nueva, hora_fin_nueva, campo_nuevo_id, profesor_sustituto_id, motivo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [horario_id, fecha_original, tipo, fecha_nueva || null, hora_inicio_nueva || null, hora_fin_nueva || null, campo_nuevo_id || null, profesor_sustituto_id || null, motivo || null]);
    const [rows] = await pool.query('SELECT * FROM horario_excepcion WHERE horario_excepcion_id = ?', [r.insertId]);
    res.status(201).json(rows[0]);
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Ya existe una excepción para esa fecha en ese horario' });
    responderError(res, error, 'createExcepcion');
  }
};

const deleteExcepcion = async (req, res) => {
  try {
    await pool.query('DELETE FROM horario_excepcion WHERE horario_excepcion_id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (error) { responderError(res, error, 'deleteExcepcion'); }
};

module.exports = { getHorariosByCurso, getHorarioEfectivo, createHorario, updateHorario, deleteHorario, createExcepcion, deleteExcepcion };
