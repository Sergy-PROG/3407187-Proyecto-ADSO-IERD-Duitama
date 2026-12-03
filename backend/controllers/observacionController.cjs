const pool = require('../config/database.cjs');
const { HttpError, responderError } = require('../utils/http.cjs');

// Protegido por accesoEstudiante en la ruta.
const getObservaciones = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT o.observacion_id, o.descripcion, o.gravedad, o.fecha, o.autor_id, u.nombre AS autor_nombre
       FROM observacion o JOIN usuario u ON u.id = o.autor_id
       WHERE o.estudiante_id = ? ORDER BY o.fecha DESC, o.observacion_id DESC`, [req.params.estudianteId]);
    res.json(rows);
  } catch (error) { responderError(res, error, 'getObservaciones'); }
};

const createObservacion = async (req, res) => {
  try {
    const { estudiante_id, descripcion, gravedad } = req.body;
    if (!estudiante_id || !descripcion) throw new HttpError(400, 'estudiante_id y descripcion son obligatorios');
    const [est] = await pool.query("SELECT 1 FROM usuario WHERE id = ? AND rol = 'estudiante'", [estudiante_id]);
    if (!est.length) throw new HttpError(404, 'Estudiante no encontrado');
    const [r] = await pool.query(
      'INSERT INTO observacion (estudiante_id, autor_id, descripcion, gravedad) VALUES (?, ?, ?, ?)',
      [estudiante_id, req.userId, descripcion, gravedad || 'leve']);
    const [rows] = await pool.query('SELECT * FROM observacion WHERE observacion_id = ?', [r.insertId]);
    res.status(201).json(rows[0]);
  } catch (error) { responderError(res, error, 'createObservacion'); }
};

const deleteObservacion = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT autor_id FROM observacion WHERE observacion_id = ?', [req.params.id]);
    if (!rows.length) throw new HttpError(404, 'Observación no encontrada');
    if (req.userRole !== 'administrador' && rows[0].autor_id !== req.userId) throw new HttpError(403, 'Solo puedes eliminar tus propias observaciones');
    await pool.query('DELETE FROM observacion WHERE observacion_id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (error) { responderError(res, error, 'deleteObservacion'); }
};

module.exports = { getObservaciones, createObservacion, deleteObservacion };
