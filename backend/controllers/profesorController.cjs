const pool = require('../config/database.cjs');
const bcrypt = require('bcryptjs');
const { HttpError, responderError } = require('../utils/http.cjs');
const { validarPassword } = require('../utils/helpers.cjs');

const SELECT_PROFESOR = `
  SELECT u.id, u.documento, u.estado, u.eps, u.arl, u.nombre, u.email, u.telefono, u.cumpleanos, u.foto, u.sexo,
    (SELECT GROUP_CONCAT(e.nombre ORDER BY e.nombre SEPARATOR ', ')
       FROM profesor_especialidad pe JOIN especialidad e ON e.especialidad_id = pe.especialidad_id
      WHERE pe.profesor_id = u.id) AS especialidades,
    (SELECT COUNT(*) FROM curso c WHERE c.profesor_id = u.id) AS cursos_asignados
  FROM usuario u WHERE u.rol = 'profesor'`;

const getProfesores = async (_req, res) => {
  try {
    const [rows] = await pool.query(`${SELECT_PROFESOR} ORDER BY u.nombre`);
    res.json(rows);
  } catch (error) { responderError(res, error, 'getProfesores'); }
};

const getProfesorById = async (req, res) => {
  try {
    const [rows] = await pool.query(`${SELECT_PROFESOR} AND u.id = ?`, [req.params.id]);
    if (!rows.length) throw new HttpError(404, 'Profesor no encontrado');
    res.json(rows[0]);
  } catch (error) { responderError(res, error, 'getProfesorById'); }
};

const createProfesor = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { nombre, email, password, telefono, cumpleanos, sexo, eps, arl, documento, especialidadIds } = req.body;
    if (!nombre || !email || !password || !sexo) throw new HttpError(400, 'Nombre, correo, contraseña y sexo son obligatorios');
    validarPassword(password);
    await conn.beginTransaction();
    const [existe] = await conn.query('SELECT id FROM usuario WHERE email = ?', [email]);
    if (existe.length) throw new HttpError(409, 'Ya existe una cuenta con ese correo');
    const [r] = await conn.query(
      `INSERT INTO usuario (nombre, email, contrasena, rol, telefono, cumpleanos, sexo, eps, arl, documento)
       VALUES (?, ?, ?, 'profesor', ?, ?, ?, ?, ?, ?)`,
      [nombre, email, await bcrypt.hash(password, 10), telefono || null, cumpleanos || null, sexo, eps || null, arl || null, documento || null]);
    if (Array.isArray(especialidadIds) && especialidadIds.length) {
      await conn.query('INSERT INTO profesor_especialidad (profesor_id, especialidad_id) VALUES ?', [especialidadIds.map((e) => [r.insertId, e])]);
    }
    await conn.commit();
    const [nuevo] = await pool.query(`${SELECT_PROFESOR} AND u.id = ?`, [r.insertId]);
    res.status(201).json(nuevo[0]);
  } catch (error) {
    await conn.rollback();
    responderError(res, error, 'createProfesor');
  } finally { conn.release(); }
};

// Si el estado pasa a 'inactivo' y aún tiene cursos, el trigger (RN-004) lo rechaza.
const updateProfesor = async (req, res) => {
  try {
    const { nombre, telefono, cumpleanos, foto, eps, arl, estado } = req.body;
    const [r] = await pool.query(
      `UPDATE usuario SET nombre = COALESCE(?, nombre), telefono = ?, cumpleanos = ?, foto = COALESCE(?, foto),
              eps = ?, arl = ?, estado = COALESCE(?, estado)
       WHERE id = ? AND rol = 'profesor'`,
      [nombre || null, telefono || null, cumpleanos || null, foto || null, eps || null, arl || null, estado || null, req.params.id]);
    if (!r.affectedRows) throw new HttpError(404, 'Profesor no encontrado');
    const [rows] = await pool.query(`${SELECT_PROFESOR} AND u.id = ?`, [req.params.id]);
    res.json(rows[0]);
  } catch (error) { responderError(res, error, 'updateProfesor'); }
};

const setEspecialidadesProfesor = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { especialidadIds } = req.body;
    if (!Array.isArray(especialidadIds)) throw new HttpError(400, 'especialidadIds debe ser un arreglo');
    await conn.beginTransaction();
    await conn.query('DELETE FROM profesor_especialidad WHERE profesor_id = ?', [req.params.id]);
    if (especialidadIds.length) {
      await conn.query('INSERT INTO profesor_especialidad (profesor_id, especialidad_id) VALUES ?', [especialidadIds.map((e) => [Number(req.params.id), e])]);
    }
    await conn.commit();
    const [rows] = await pool.query(`${SELECT_PROFESOR} AND u.id = ?`, [req.params.id]);
    res.json(rows[0]);
  } catch (error) {
    await conn.rollback();
    responderError(res, error, 'setEspecialidadesProfesor');
  } finally { conn.release(); }
};

const deleteProfesor = async (req, res) => {
  try {
    await pool.query("DELETE FROM usuario WHERE id = ? AND rol = 'profesor'", [req.params.id]);
    res.json({ success: true });
  } catch (error) { responderError(res, error, 'deleteProfesor'); }
};

module.exports = { getProfesores, getProfesorById, createProfesor, updateProfesor, setEspecialidadesProfesor, deleteProfesor };
