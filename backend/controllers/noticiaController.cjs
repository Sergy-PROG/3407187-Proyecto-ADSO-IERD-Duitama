const pool = require('../config/database.cjs');
const { HttpError, responderError } = require('../utils/http.cjs');
const { parseJSON } = require('../utils/helpers.cjs');

const SELECT_NOTICIA = `
  SELECT p.publicacion_id AS id, p.titulo, p.foto, p.cuerpo, p.categoria, p.fecha_publicacion, p.fecha_fin,
         p.autor_id, u.nombre AS autor_nombre,
         (SELECT JSON_ARRAYAGG(r.url) FROM recurso_publicacion r WHERE r.publicacion_id = p.publicacion_id) AS recursos
  FROM publicacion p JOIN usuario u ON u.id = p.autor_id`;

const armar = (n) => ({ ...n, recursos: parseJSON(n.recursos) });

// Público: solo las vigentes (sin fecha_fin o con fecha_fin futura).
// El administrador (con token) las ve todas, también las vencidas.
const getNoticias = async (req, res) => {
  try {
    const todas = req.userRole === 'administrador';
    const [rows] = await pool.query(
      `${SELECT_NOTICIA} ${todas ? '' : 'WHERE p.fecha_fin IS NULL OR p.fecha_fin >= NOW()'} ORDER BY p.fecha_publicacion DESC`);
    res.json(rows.map(armar));
  } catch (error) { responderError(res, error, 'getNoticias'); }
};

async function guardarRecursos(conn, publicacionId, recursos) {
  await conn.query('DELETE FROM recurso_publicacion WHERE publicacion_id = ?', [publicacionId]);
  const urls = (Array.isArray(recursos) ? recursos : []).map((u) => String(u).trim()).filter(Boolean);
  if (urls.length) await conn.query('INSERT INTO recurso_publicacion (publicacion_id, url) VALUES ?', [urls.map((u) => [publicacionId, u])]);
}

const createNoticia = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { titulo, foto, cuerpo, categoria, fecha_fin, recursos } = req.body;
    if (!titulo || !cuerpo) throw new HttpError(400, 'Título y cuerpo son obligatorios');
    await conn.beginTransaction();
    const [r] = await conn.query(
      'INSERT INTO publicacion (titulo, foto, cuerpo, categoria, autor_id, fecha_fin) VALUES (?, ?, ?, ?, ?, ?)',
      [titulo, foto || null, cuerpo, categoria || null, req.userId, fecha_fin || null]);
    await guardarRecursos(conn, r.insertId, recursos);
    await conn.commit();
    const [rows] = await pool.query(`${SELECT_NOTICIA} WHERE p.publicacion_id = ?`, [r.insertId]);
    res.status(201).json(armar(rows[0]));
  } catch (error) {
    await conn.rollback();
    responderError(res, error, 'createNoticia');
  } finally { conn.release(); }
};

const updateNoticia = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { titulo, foto, cuerpo, categoria, fecha_fin, recursos } = req.body;
    await conn.beginTransaction();
    const [r] = await conn.query(
      'UPDATE publicacion SET titulo = COALESCE(?, titulo), foto = ?, cuerpo = COALESCE(?, cuerpo), categoria = ?, fecha_fin = ? WHERE publicacion_id = ?',
      [titulo || null, foto || null, cuerpo || null, categoria || null, fecha_fin || null, req.params.id]);
    if (!r.affectedRows) throw new HttpError(404, 'Noticia no encontrada');
    if (recursos !== undefined) await guardarRecursos(conn, req.params.id, recursos);
    await conn.commit();
    const [rows] = await pool.query(`${SELECT_NOTICIA} WHERE p.publicacion_id = ?`, [req.params.id]);
    res.json(armar(rows[0]));
  } catch (error) {
    await conn.rollback();
    responderError(res, error, 'updateNoticia');
  } finally { conn.release(); }
};

const deleteNoticia = async (req, res) => {
  try {
    await pool.query('DELETE FROM publicacion WHERE publicacion_id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (error) { responderError(res, error, 'deleteNoticia'); }
};

module.exports = { getNoticias, createNoticia, updateNoticia, deleteNoticia };
