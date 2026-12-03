const pool = require('../config/database.cjs');
const { HttpError, responderError } = require('../utils/http.cjs');

const SELECT_CURSO = `
  SELECT c.curso_id, c.nombre_grupo, c.cupo_maximo,
         cat.categoria_id, cat.nombre AS categoria_nombre, cat.edad_minima, cat.edad_maxima,
         c.profesor_id, u.nombre AS profesor_nombre,
         (SELECT COUNT(*) FROM inscripcion i
           WHERE i.curso_id = c.curso_id AND i.estado IN ('pendiente', 'activa', 'suspendida')) AS estudiantes_inscritos
  FROM curso c
  JOIN categoria cat ON cat.categoria_id = c.categoria_id
  LEFT JOIN usuario u ON u.id = c.profesor_id`;

const conCupos = (c) => ({ ...c, cupos_libres: Math.max(c.cupo_maximo - c.estudiantes_inscritos, 0) });

const getCursos = async (req, res) => {
  try {
    const { categoria_id } = req.query;
    const [rows] = await pool.query(
      `${SELECT_CURSO} ${categoria_id ? 'WHERE c.categoria_id = ?' : ''} ORDER BY cat.edad_minima, c.nombre_grupo`,
      categoria_id ? [categoria_id] : []);
    res.json(rows.map(conCupos));
  } catch (error) { responderError(res, error, 'getCursos'); }
};

// Cursos cuya categoría admite la edad indicada (para inscribir a un hijo).
const getCursosDisponibles = async (req, res) => {
  try {
    const edad = Number(req.query.edad);
    if (!Number.isInteger(edad) || edad < 0) throw new HttpError(400, 'La edad no es válida');
    const [rows] = await pool.query(
      `${SELECT_CURSO} WHERE cat.edad_minima <= ? AND cat.edad_maxima >= ? ORDER BY cat.edad_minima, c.nombre_grupo`, [edad, edad]);
    res.json(rows.map(conCupos));
  } catch (error) { responderError(res, error, 'getCursosDisponibles'); }
};

const getCursoById = async (req, res) => {
  try {
    const [rows] = await pool.query(`${SELECT_CURSO} WHERE c.curso_id = ?`, [req.params.id]);
    if (!rows.length) throw new HttpError(404, 'Curso no encontrado');
    res.json(conCupos(rows[0]));
  } catch (error) { responderError(res, error, 'getCursoById'); }
};

// Si el profesor ya tiene 3 grupos, el trigger RN-003 lo rechaza con su mensaje.
// El cupo debe ser un entero mayor a 0 (antes, un 0 se convertía en silencio en 25).
function validarCupo(valor) {
  const n = Number(valor);
  if (!Number.isInteger(n) || n < 1 || n > 500) throw new HttpError(400, 'El cupo máximo debe ser un número entero entre 1 y 500');
  return n;
}

const createCurso = async (req, res) => {
  try {
    const { categoria_id, nombre_grupo, profesor_id, cupo_maximo } = req.body;
    if (!categoria_id || !nombre_grupo) throw new HttpError(400, 'Categoría y nombre de grupo son obligatorios');
    const cupo = cupo_maximo === undefined || cupo_maximo === '' || cupo_maximo === null ? 25 : validarCupo(cupo_maximo);
    const [r] = await pool.query(
      'INSERT INTO curso (categoria_id, nombre_grupo, profesor_id, cupo_maximo) VALUES (?, ?, ?, ?)',
      [categoria_id, nombre_grupo, profesor_id || null, cupo]);
    const [rows] = await pool.query(`${SELECT_CURSO} WHERE c.curso_id = ?`, [r.insertId]);
    res.status(201).json(conCupos(rows[0]));
  } catch (error) { responderError(res, error, 'createCurso'); }
};

const updateCurso = async (req, res) => {
  try {
    // Actualización PARCIAL: lo que no se envía no se toca (antes, omitir profesor_id dejaba el curso sin profesor).
    const sets = [];
    const params = [];
    if (req.body.nombre_grupo !== undefined && String(req.body.nombre_grupo).trim()) { sets.push('nombre_grupo = ?'); params.push(String(req.body.nombre_grupo).trim()); }
    if (req.body.profesor_id !== undefined) { sets.push('profesor_id = ?'); params.push(req.body.profesor_id || null); }
    if (req.body.cupo_maximo !== undefined) { sets.push('cupo_maximo = ?'); params.push(validarCupo(req.body.cupo_maximo)); }
    if (!sets.length) throw new HttpError(400, 'No hay ningún cambio para guardar');
    const [r] = await pool.query(`UPDATE curso SET ${sets.join(', ')} WHERE curso_id = ?`, [...params, req.params.id]);
    if (!r.affectedRows) throw new HttpError(404, 'Curso no encontrado');
    const [rows] = await pool.query(`${SELECT_CURSO} WHERE c.curso_id = ?`, [req.params.id]);
    res.json(conCupos(rows[0]));
  } catch (error) { responderError(res, error, 'updateCurso'); }
};

const deleteCurso = async (req, res) => {
  try {
    await pool.query('DELETE FROM curso WHERE curso_id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (error) { responderError(res, error, 'deleteCurso'); }
};

module.exports = { getCursos, getCursosDisponibles, getCursoById, createCurso, updateCurso, deleteCurso };
