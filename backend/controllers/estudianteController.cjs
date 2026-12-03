const pool = require('../config/database.cjs');
const { HttpError, responderError } = require('../utils/http.cjs');
const { validarDatosEstudiante, crearUsuarioEstudiante, inscribir } = require('../services/estudiantes.cjs');

const ESTADOS_INSCRIPCION = ['pendiente', 'activa', 'suspendida', 'finalizada', 'retirada'];

// Estudiante + su inscripción vigente (la más relevante) + curso y categoría.
const SELECT_ESTUDIANTE = `
  SELECT u.id, u.documento, u.nombre, u.foto, u.sexo, u.cumpleanos, u.telefono, u.eps,
         i.inscripcion_id, COALESCE(i.estado, 'sin_inscripcion') AS estado, i.fecha_inscripcion,
         c.curso_id, c.nombre_grupo, c.profesor_id, cat.categoria_id, cat.nombre AS categoria_nombre
  FROM usuario u
  LEFT JOIN inscripcion i ON i.inscripcion_id = (
      SELECT i2.inscripcion_id FROM inscripcion i2 WHERE i2.estudiante_id = u.id
      ORDER BY FIELD(i2.estado, 'activa', 'suspendida', 'pendiente', 'finalizada', 'retirada'),
               i2.fecha_inscripcion DESC, i2.inscripcion_id DESC LIMIT 1)
  LEFT JOIN curso c ON c.curso_id = i.curso_id
  LEFT JOIN categoria cat ON cat.categoria_id = c.categoria_id
  WHERE u.rol = 'estudiante'`;

// Staff: el administrador ve todo; el profesor, solo los estudiantes de sus cursos.
const getEstudiantes = async (req, res) => {
  try {
    const { curso_id, categoria_id, estado } = req.query;
    const clausulas = [];
    const params = [];
    if (req.userRole === 'profesor') { clausulas.push('c.profesor_id = ?'); params.push(req.userId); }
    if (curso_id) { clausulas.push('c.curso_id = ?'); params.push(curso_id); }
    if (categoria_id) { clausulas.push('cat.categoria_id = ?'); params.push(categoria_id); }
    if (estado) { clausulas.push('i.estado = ?'); params.push(estado); }
    const [rows] = await pool.query(
      `${SELECT_ESTUDIANTE} ${clausulas.length ? 'AND ' + clausulas.join(' AND ') : ''} ORDER BY u.nombre`, params);
    res.json(rows);
  } catch (error) { responderError(res, error, 'getEstudiantes'); }
};

// Protegido por accesoEstudiante en la ruta (propio / acudiente vinculado CON pagos al día / staff).
const getEstudianteById = async (req, res) => {
  try {
    const [rows] = await pool.query(`${SELECT_ESTUDIANTE} AND u.id = ?`, [req.params.id]);
    if (!rows.length) throw new HttpError(404, 'Estudiante no encontrado');
    if (req.userRole === 'profesor' && rows[0].profesor_id !== req.userId) throw new HttpError(403, 'Acceso denegado');
    res.json(rows[0]);
  } catch (error) { responderError(res, error, 'getEstudianteById'); }
};

// Solo administrador. Crea usuario + inscripción (activa por defecto: el
// administrador decide; los hijos que registra un acudiente nacen 'pendiente' y se pagan).
const createEstudiante = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { nombre, documento, sexo, cumpleanos, eps, email, password, curso_id, acudiente_id } = req.body;
    const estado = req.body.estado || 'activa';
    validarDatosEstudiante({ nombre, documento, sexo, cumpleanos });
    if (!curso_id) throw new HttpError(400, 'El curso es obligatorio');
    if (!ESTADOS_INSCRIPCION.includes(estado)) throw new HttpError(400, 'Estado de inscripción no válido');

    await conn.beginTransaction();
    const id = await crearUsuarioEstudiante(conn, { nombre, documento, sexo, cumpleanos, eps, email, password });
    await inscribir(conn, id, curso_id, estado);
    if (acudiente_id) {
      await conn.query('INSERT INTO estudiante_acudiente (acudiente_id, estudiante_id, activo, principal) VALUES (?, ?, TRUE, TRUE)', [acudiente_id, id]);
    }
    await conn.commit();
    const [rows] = await pool.query(`${SELECT_ESTUDIANTE} AND u.id = ?`, [id]);
    res.status(201).json(rows[0]);
  } catch (error) {
    await conn.rollback();
    responderError(res, error, 'createEstudiante');
  } finally { conn.release(); }
};

// Cambiar de curso o de estado actúa sobre la inscripción vigente (el
// cupo lo valida el trigger RN-001).
const updateEstudiante = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { nombre, cumpleanos, foto, sexo, eps, telefono, curso_id, estado } = req.body;
    if (estado !== undefined && !ESTADOS_INSCRIPCION.includes(estado)) throw new HttpError(400, 'Estado de inscripción no válido');

    await conn.beginTransaction();
    const [u] = await conn.query(
      `UPDATE usuario SET nombre = COALESCE(?, nombre), cumpleanos = COALESCE(?, cumpleanos), foto = COALESCE(?, foto),
              sexo = COALESCE(?, sexo), eps = COALESCE(?, eps), telefono = COALESCE(?, telefono)
       WHERE id = ? AND rol = 'estudiante'`,
      [nombre || null, cumpleanos || null, foto || null, sexo || null, eps ?? null, telefono || null, req.params.id]);
    if (!u.affectedRows) throw new HttpError(404, 'Estudiante no encontrado');

    const [vigente] = await conn.query(
      `SELECT inscripcion_id FROM inscripcion WHERE estudiante_id = ?
       ORDER BY FIELD(estado, 'activa', 'suspendida', 'pendiente', 'finalizada', 'retirada'), fecha_inscripcion DESC, inscripcion_id DESC LIMIT 1`,
      [req.params.id]);

    if (vigente.length) {
      if (curso_id) await conn.query('UPDATE inscripcion SET curso_id = ? WHERE inscripcion_id = ?', [curso_id, vigente[0].inscripcion_id]);
      if (estado) await conn.query('UPDATE inscripcion SET estado = ? WHERE inscripcion_id = ?', [estado, vigente[0].inscripcion_id]);
    } else if (curso_id) {
      await inscribir(conn, req.params.id, curso_id, estado || 'activa');
    }
    await conn.commit();

    const [rows] = await pool.query(`${SELECT_ESTUDIANTE} AND u.id = ?`, [req.params.id]);
    res.json(rows[0]);
  } catch (error) {
    await conn.rollback();
    responderError(res, error, 'updateEstudiante');
  } finally { conn.release(); }
};

// Solo administrador. ON DELETE CASCADE borra inscripciones, pagos, notas y asistencias.
const deleteEstudiante = async (req, res) => {
  try {
    await pool.query("DELETE FROM usuario WHERE id = ? AND rol = 'estudiante'", [req.params.id]);
    res.json({ success: true });
  } catch (error) { responderError(res, error, 'deleteEstudiante'); }
};

module.exports = { getEstudiantes, getEstudianteById, createEstudiante, updateEstudiante, deleteEstudiante };
