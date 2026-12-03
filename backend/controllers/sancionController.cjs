const pool = require('../config/database.cjs');
const { HttpError, responderError } = require('../utils/http.cjs');
const { POLITICAS_VERSION } = require('../config/politicas.cjs');
const { VIGENTE_SQL, notificar } = require('../services/sanciones.cjs');

const TIPOS = ['advertencia', 'suspension_temporal', 'bloqueo_definitivo'];
const CATEGORIAS = ['privacidad', 'seguridad', 'pagos', 'convivencia', 'uso_indebido'];
const GRAVEDADES = ['leve', 'grave', 'muy_grave'];
const MOTIVO_MIN = 20;

const FECHA = (col) => `DATE_FORMAT(${col}, '%Y-%m-%d %H:%i:%s')`;
const SELECT_SANCION = `
  SELECT s.sancion_id, s.usuario_id, u.nombre AS usuario_nombre, u.email AS usuario_email, u.rol AS usuario_rol,
         s.norma_id, n.codigo AS norma_codigo, n.titulo AS norma_titulo, n.gravedad AS norma_gravedad,
         s.tipo, s.motivo, s.evidencia, s.descargos,
         ${FECHA('s.fecha_inicio')} AS fecha_inicio, ${FECHA('s.fecha_fin')} AS fecha_fin, s.estado,
         cp.nombre AS creada_por_nombre, rp.nombre AS revocada_por_nombre,
         ${FECHA('s.fecha_revocacion')} AS fecha_revocacion, s.motivo_revocacion,
         (${VIGENTE_SQL}) AS vigente
  FROM sancion s
  JOIN usuario u ON u.id = s.usuario_id
  JOIN norma n ON n.norma_id = s.norma_id
  JOIN usuario cp ON cp.id = s.creada_por
  LEFT JOIN usuario rp ON rp.id = s.revocada_por`;

const armar = (r) => ({
  ...r,
  vigente: Boolean(r.vigente),
  estado_efectivo: r.estado === 'revocada' ? 'revocada' : r.tipo === 'advertencia' ? 'advertencia' : r.vigente ? 'vigente' : 'cumplida'
});

const cargar = async (id) => {
  const [rows] = await pool.query(`${SELECT_SANCION} WHERE s.sancion_id = ?`, [id]);
  return rows[0] ? armar(rows[0]) : null;
};

// ================= NORMAS =================
// Público: las normas vigentes (cualquier persona puede leerlas, incluso antes de registrarse).
const listarNormas = async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT norma_id, codigo, categoria, titulo, descripcion, gravedad, sancion_sugerida FROM norma WHERE activa = TRUE ORDER BY codigo');
    res.json({ version: POLITICAS_VERSION, normas: rows });
  } catch (error) { responderError(res, error, 'listarNormas'); }
};

const listarNormasAdmin = async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT n.*, (SELECT COUNT(*) FROM sancion s WHERE s.norma_id = n.norma_id) AS veces_aplicada FROM norma n ORDER BY n.codigo`);
    res.json(rows.map((n) => ({ ...n, activa: Boolean(n.activa) })));
  } catch (error) { responderError(res, error, 'listarNormasAdmin'); }
};

function validarNorma(b, parcial = false) {
  const falta = (k) => !parcial && (b[k] === undefined || b[k] === null || b[k] === '');
  if (['codigo', 'categoria', 'titulo', 'descripcion', 'gravedad', 'sancion_sugerida'].some(falta)) {
    throw new HttpError(400, 'Código, categoría, título, descripción, gravedad y sanción sugerida son obligatorios');
  }
  if (b.codigo !== undefined && !/^[A-Z]-\d{2,3}$/.test(String(b.codigo))) throw new HttpError(400, 'El código debe verse así: N-13');
  if (b.categoria !== undefined && !CATEGORIAS.includes(b.categoria)) throw new HttpError(400, 'Categoría no válida');
  if (b.gravedad !== undefined && !GRAVEDADES.includes(b.gravedad)) throw new HttpError(400, 'Gravedad no válida');
  if (b.sancion_sugerida !== undefined && !TIPOS.includes(b.sancion_sugerida)) throw new HttpError(400, 'Sanción sugerida no válida');
  if (b.descripcion !== undefined && String(b.descripcion).trim().length < 30) throw new HttpError(400, 'Describe la norma con claridad (mínimo 30 caracteres)');
}

const crearNorma = async (req, res) => {
  try {
    validarNorma(req.body);
    const b = req.body;
    const [r] = await pool.query(
      'INSERT INTO norma (codigo, categoria, titulo, descripcion, gravedad, sancion_sugerida) VALUES (?, ?, ?, ?, ?, ?)',
      [b.codigo, b.categoria, String(b.titulo).trim(), String(b.descripcion).trim(), b.gravedad, b.sancion_sugerida]);
    const [rows] = await pool.query('SELECT * FROM norma WHERE norma_id = ?', [r.insertId]);
    res.status(201).json({ ...rows[0], activa: Boolean(rows[0].activa) });
  } catch (error) { responderError(res, error, 'crearNorma'); }
};

const actualizarNorma = async (req, res) => {
  try {
    validarNorma(req.body, true);
    const permitidos = ['codigo', 'categoria', 'titulo', 'descripcion', 'gravedad', 'sancion_sugerida', 'activa'];
    const cols = permitidos.filter((k) => req.body[k] !== undefined);
    if (!cols.length) throw new HttpError(400, 'No hay nada que actualizar');
    const [r] = await pool.query(
      `UPDATE norma SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE norma_id = ?`,
      [...cols.map((c) => (c === 'activa' ? (req.body.activa ? 1 : 0) : req.body[c])), req.params.id]);
    if (!r.affectedRows) throw new HttpError(404, 'Norma no encontrada');
    const [rows] = await pool.query('SELECT * FROM norma WHERE norma_id = ?', [req.params.id]);
    res.json({ ...rows[0], activa: Boolean(rows[0].activa) });
  } catch (error) { responderError(res, error, 'actualizarNorma'); }
};

// Una norma que ya se aplicó no se borra (rompería la historia): se desactiva.
const eliminarNorma = async (req, res) => {
  try {
    await pool.query('DELETE FROM norma WHERE norma_id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (error) { responderError(res, error, 'eliminarNorma'); }
};

// ================= SANCIONES =================
const listar = async (req, res) => {
  try {
    const { usuario_id, estado, q, norma_id, tipo } = req.query;
    const clausulas = [];
    const params = [];
    if (usuario_id) { clausulas.push('s.usuario_id = ?'); params.push(usuario_id); }
    if (norma_id) { clausulas.push('s.norma_id = ?'); params.push(norma_id); }
    if (tipo && TIPOS.includes(tipo)) { clausulas.push('s.tipo = ?'); params.push(tipo); }
    if (estado === 'vigentes') clausulas.push(`(${VIGENTE_SQL})`);
    if (estado === 'historial') clausulas.push(`NOT (${VIGENTE_SQL})`);
    if (q) { clausulas.push('(u.nombre LIKE ? OR u.email LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }
    const [rows] = await pool.query(
      `${SELECT_SANCION} ${clausulas.length ? 'WHERE ' + clausulas.join(' AND ') : ''} ORDER BY s.created_at DESC, s.sancion_id DESC LIMIT 300`, params);
    res.json(rows.map(armar));
  } catch (error) { responderError(res, error, 'listarSanciones'); }
};

// Antecedentes de un usuario (para decidir con proporcionalidad y reincidencia).
const deUsuario = async (req, res) => {
  try {
    const [rows] = await pool.query(`${SELECT_SANCION} WHERE s.usuario_id = ? ORDER BY s.created_at DESC, s.sancion_id DESC`, [req.params.id]);
    const lista = rows.map(armar);
    res.json({
      sanciones: lista,
      resumen: {
        total: lista.length,
        vigentes: lista.filter((s) => s.estado_efectivo === 'vigente').length,
        advertencias: lista.filter((s) => s.tipo === 'advertencia' && s.estado !== 'revocada').length,
        revocadas: lista.filter((s) => s.estado === 'revocada').length
      }
    });
  } catch (error) { responderError(res, error, 'sancionesDeUsuario'); }
};

// Cualquier usuario puede ver sus propias medidas (derecho a conocer su información).
const mias = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT s.sancion_id, n.codigo AS norma_codigo, n.titulo AS norma_titulo, s.tipo, s.motivo, s.descargos,
              ${FECHA('s.fecha_inicio')} AS fecha_inicio, ${FECHA('s.fecha_fin')} AS fecha_fin, s.estado, (${VIGENTE_SQL}) AS vigente
       FROM sancion s JOIN norma n ON n.norma_id = s.norma_id WHERE s.usuario_id = ? ORDER BY s.created_at DESC`, [req.userId]);
    res.json(rows.map((r) => ({ ...r, vigente: Boolean(r.vigente) })));
  } catch (error) { responderError(res, error, 'misSanciones'); }
};

const resumen = async (_req, res) => {
  try {
    const [[r]] = await pool.query(
      `SELECT
         COALESCE(SUM(${VIGENTE_SQL}), 0) AS vigentes,
         COALESCE(SUM(s.tipo = 'advertencia' AND s.estado = 'activa' AND s.created_at > NOW() - INTERVAL 30 DAY), 0) AS advertencias_30d,
         COUNT(*) AS total
       FROM sancion s`);
    res.json({ vigentes: Number(r.vigentes), advertencias_30d: Number(r.advertencias_30d), total: Number(r.total) });
  } catch (error) { responderError(res, error, 'resumenSanciones'); }
};

// Una persona está "al frente" del sistema: no se puede dejar sin administradores activos.
async function quedaOtroAdminActivo(excluirId) {
  const [[r]] = await pool.query(
    `SELECT COUNT(*) AS n FROM usuario u
     WHERE u.rol = 'administrador' AND u.estado = 'activo' AND u.id <> ?
       AND NOT EXISTS (SELECT 1 FROM sancion s WHERE s.usuario_id = u.id AND ${VIGENTE_SQL})`, [excluirId]);
  return Number(r.n) > 0;
}

const crear = async (req, res) => {
  try {
    const b = req.body;
    const usuarioId = Number(b.usuario_id);
    const normaId = Number(b.norma_id);
    if (!usuarioId || !normaId || !TIPOS.includes(b.tipo)) throw new HttpError(400, 'Usuario, norma y tipo de medida son obligatorios');
    if (usuarioId === req.userId) throw new HttpError(400, 'No puedes sancionarte a ti mismo');

    const motivo = String(b.motivo || '').trim();
    if (motivo.length < MOTIVO_MIN) throw new HttpError(400, `Describe los hechos concretos que motivan la medida (mínimo ${MOTIVO_MIN} caracteres)`);
    if (motivo.length > 2000) throw new HttpError(400, 'El motivo es demasiado largo (máximo 2000 caracteres)');
    const evidencia = String(b.evidencia || '').trim().slice(0, 500) || null;
    const descargos = String(b.descargos || '').trim().slice(0, 2000) || null;

    const [[usuario]] = await pool.query('SELECT id, rol FROM usuario WHERE id = ?', [usuarioId]);
    if (!usuario) throw new HttpError(404, 'Usuario no encontrado');
    const [[norma]] = await pool.query('SELECT norma_id, activa FROM norma WHERE norma_id = ?', [normaId]);
    if (!norma) throw new HttpError(404, 'Norma no encontrada');
    if (!norma.activa) throw new HttpError(400, 'Esa norma está desactivada: no se puede aplicar');

    if (b.tipo !== 'advertencia' && usuario.rol === 'administrador' && !(await quedaOtroAdminActivo(usuarioId))) {
      throw new HttpError(409, 'No se puede suspender al único administrador activo: el sistema quedaría sin quién lo administre');
    }

    let sql = 'INSERT INTO sancion (usuario_id, norma_id, tipo, motivo, evidencia, descargos, creada_por, fecha_fin) VALUES (?, ?, ?, ?, ?, ?, ?, ';
    const params = [usuarioId, normaId, b.tipo, motivo, evidencia, descargos, req.userId];
    if (b.tipo === 'suspension_temporal') {
      const dias = Number(b.duracion_dias);
      if (!Number.isInteger(dias) || dias < 1 || dias > 365) throw new HttpError(400, 'La duración de la suspensión debe ser de 1 a 365 días');
      sql += 'DATE_ADD(NOW(), INTERVAL ? DAY))';
      params.push(dias);
    } else {
      sql += 'NULL)';
    }
    const [r] = await pool.query(sql, params);

    const creada = await cargar(r.insertId);
    notificar('creada', creada); // sin await: el aviso no demora ni deshace la sanción
    res.status(201).json(creada);
  } catch (error) { responderError(res, error, 'crearSancion'); }
};

const revocar = async (req, res) => {
  try {
    const motivo = String(req.body.motivo || '').trim();
    if (motivo.length < 10) throw new HttpError(400, 'Indica el motivo de la revocación (mínimo 10 caracteres)');
    const [r] = await pool.query(
      `UPDATE sancion SET estado = 'revocada', revocada_por = ?, fecha_revocacion = NOW(), motivo_revocacion = ?
       WHERE sancion_id = ? AND estado = 'activa'`, [req.userId, motivo.slice(0, 255), req.params.id]);
    if (!r.affectedRows) {
      const existente = await cargar(req.params.id);
      throw existente ? new HttpError(409, 'La sanción ya estaba revocada') : new HttpError(404, 'Sanción no encontrada');
    }
    const revocada = await cargar(req.params.id);
    notificar('revocada', revocada);
    res.json(revocada);
  } catch (error) { responderError(res, error, 'revocarSancion'); }
};

// Solo se puede complementar con los descargos del usuario y la evidencia.
const actualizar = async (req, res) => {
  try {
    const sets = [];
    const params = [];
    if (req.body.descargos !== undefined) { sets.push('descargos = ?'); params.push(String(req.body.descargos).trim().slice(0, 2000) || null); }
    if (req.body.evidencia !== undefined) { sets.push('evidencia = ?'); params.push(String(req.body.evidencia).trim().slice(0, 500) || null); }
    if (!sets.length) throw new HttpError(400, 'Solo se pueden actualizar los descargos y la evidencia');
    const [r] = await pool.query(`UPDATE sancion SET ${sets.join(', ')} WHERE sancion_id = ? AND estado = 'activa'`, [...params, req.params.id]);
    if (!r.affectedRows) throw new HttpError(409, 'Solo se pueden complementar sanciones activas');
    res.json(await cargar(req.params.id));
  } catch (error) { responderError(res, error, 'actualizarSancion'); }
};

module.exports = {
  listarNormas, listarNormasAdmin, crearNorma, actualizarNorma, eliminarNorma,
  listar, deUsuario, mias, resumen, crear, revocar, actualizar
};
