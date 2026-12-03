const pool = require('../config/database.cjs');
const { HttpError, responderError } = require('../utils/http.cjs');
const { esFechaISO } = require('../utils/helpers.cjs');
const pasarela = require('../services/pasarela.cjs');
const pagos = require('../services/pagos.cjs');
const { pagosDeInscripcion } = require('../services/acceso.cjs');

const usuarioDe = async (req) => {
  const [rows] = await pool.query('SELECT id, rol, email FROM usuario WHERE id = ?', [req.userId]);
  return rows[0];
};

const SELECT_PAGOS_ADMIN = `
  SELECT v.pago_id, v.inscripcion_id, i.estudiante_id, ue.nombre AS estudiante_nombre, i.estado AS estado_inscripcion,
         v.tipo_pago_id, t.nombre AS tipo_pago, t.requerido_acceso, t.orden,
         v.monto, v.pagado, v.falta, v.estado, v.fecha_vencimiento, v.fecha_pago
  FROM vista_saldo_pago v
  JOIN tipo_pago t ON t.tipo_pago_id = v.tipo_pago_id
  JOIN inscripcion i ON i.inscripcion_id = v.inscripcion_id
  JOIN usuario ue ON ue.id = i.estudiante_id`;

// Administrador: todas las obligaciones (filtro opcional por estudiante).
const getPagos = async (req, res) => {
  try {
    const { estudiante_id } = req.query;
    const [rows] = await pool.query(
      `${SELECT_PAGOS_ADMIN} ${estudiante_id ? 'WHERE i.estudiante_id = ?' : ''} ORDER BY ue.nombre, i.inscripcion_id DESC, t.orden`,
      estudiante_id ? [estudiante_id] : []);
    res.json(rows.map((p) => ({ ...p, requerido_acceso: Boolean(p.requerido_acceso) })));
  } catch (error) { responderError(res, error, 'getPagos'); }
};

// Pagos de un estudiante con su historial de transacciones. Protegido solo
// por pertenencia (un hijo sin acceso debe poder consultarse y pagarse).
const getPagosEstudiante = async (req, res) => {
  try {
    const [inscs] = await pool.query('SELECT inscripcion_id, estado FROM inscripcion WHERE estudiante_id = ? ORDER BY inscripcion_id DESC', [req.params.id]);
    const resultado = [];
    for (const insc of inscs) {
      const lista = await pagosDeInscripcion(insc.inscripcion_id);
      for (const p of lista) {
        const [txs] = await pool.query(
          `SELECT t.transaccion_id, t.referencia, t.monto, t.estado, t.pasarela, t.metodo, t.created_at, u.nombre AS pagado_por
           FROM transaccion_pago t LEFT JOIN usuario u ON u.id = t.usuario_id
           WHERE t.pago_id = ? ORDER BY t.transaccion_id DESC`, [p.pago_id]);
        resultado.push({ ...p, estado_inscripcion: insc.estado, transacciones: txs.map((t) => ({ ...t, monto: Number(t.monto) })) });
      }
    }
    res.json(resultado);
  } catch (error) { responderError(res, error, 'getPagosEstudiante'); }
};

// Administrador: crea una obligación (ej. una mensualidad) para una inscripción.
const createPago = async (req, res) => {
  try {
    const { tipo_pago_id, monto, fecha_vencimiento } = req.body;
    let inscripcionId = Number(req.body.inscripcion_id);
    if (!inscripcionId && req.body.estudiante_id) {
      const [r] = await pool.query(
        `SELECT inscripcion_id FROM inscripcion WHERE estudiante_id = ?
         ORDER BY FIELD(estado, 'activa', 'suspendida', 'pendiente', 'finalizada', 'retirada'), inscripcion_id DESC LIMIT 1`, [req.body.estudiante_id]);
      inscripcionId = r[0]?.inscripcion_id;
    }
    if (!inscripcionId || !tipo_pago_id) throw new HttpError(400, 'El estudiante (o inscripción) y el tipo de pago son obligatorios');
    if (fecha_vencimiento && !esFechaISO(fecha_vencimiento)) throw new HttpError(400, 'La fecha de vencimiento no es válida');

    const [tipo] = await pool.query('SELECT valor_base FROM tipo_pago WHERE tipo_pago_id = ?', [tipo_pago_id]);
    if (!tipo.length) throw new HttpError(400, 'El tipo de pago no existe');
    const valor = monto === undefined || monto === '' ? Number(tipo[0].valor_base) : Number(monto);
    if (!Number.isFinite(valor) || valor <= 0) throw new HttpError(400, 'El monto debe ser mayor a 0 (o define un valor base en el tipo de pago)');

    const [r] = await pool.query(
      'INSERT INTO pago (inscripcion_id, tipo_pago_id, monto, fecha_vencimiento) VALUES (?, ?, ?, ?)',
      [inscripcionId, tipo_pago_id, valor, fecha_vencimiento || null]);
    const [rows] = await pool.query(`${SELECT_PAGOS_ADMIN} WHERE v.pago_id = ?`, [r.insertId]);
    res.status(201).json(rows[0]);
  } catch (error) { responderError(res, error, 'createPago'); }
};

const updatePago = async (req, res) => {
  try {
    const { monto, fecha_vencimiento, estado } = req.body;
    if (estado && !['pendiente', 'vencido'].includes(estado)) throw new HttpError(400, 'Solo se puede marcar manualmente como pendiente o vencido (el pago completo lo determinan los abonos)');
    await pool.query(
      'UPDATE pago SET monto = COALESCE(?, monto), fecha_vencimiento = COALESCE(?, fecha_vencimiento), estado = COALESCE(?, estado) WHERE pago_id = ?',
      [monto ? Number(monto) : null, fecha_vencimiento || null, estado || null, req.params.id]);
    await pool.query('CALL sp_recalcular_pago(?)', [req.params.id]);
    const [rows] = await pool.query(`${SELECT_PAGOS_ADMIN} WHERE v.pago_id = ?`, [req.params.id]);
    if (!rows.length) throw new HttpError(404, 'Pago no encontrado');
    res.json(rows[0]);
  } catch (error) { responderError(res, error, 'updatePago'); }
};

const deletePago = async (req, res) => {
  try {
    await pool.query('DELETE FROM pago WHERE pago_id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (error) { responderError(res, error, 'deletePago'); }
};

// Acudiente (o admin): inicia el pago de una obligación, total o abono.
const crearCheckout = async (req, res) => {
  try {
    const usuario = await usuarioDe(req);
    const checkout = await pagos.iniciarCheckout({ pagoId: Number(req.params.id), monto: req.body.monto, usuario });
    res.status(201).json(checkout);
  } catch (error) { responderError(res, error, 'crearCheckout'); }
};

// Administrador: registra un pago hecho por fuera (efectivo, consignación).
const pagoManual = async (req, res) => {
  try {
    const usuario = await usuarioDe(req);
    const r = await pagos.registrarPagoManual({ pagoId: Number(req.params.id), monto: req.body.monto, metodo: req.body.metodo, usuario });
    res.status(201).json({ success: true, ...r });
  } catch (error) { responderError(res, error, 'pagoManual'); }
};

async function puedeVerTransaccion(req, tx) {
  if (req.userRole === 'administrador') return true;
  return tx.usuario_id === req.userId;
}

async function cargarTransaccion(referencia) {
  const [rows] = await pool.query(
    `SELECT t.*, p.inscripcion_id, tp.nombre AS tipo_pago, ue.nombre AS estudiante_nombre
     FROM transaccion_pago t JOIN pago p ON p.pago_id = t.pago_id JOIN tipo_pago tp ON tp.tipo_pago_id = p.tipo_pago_id
     JOIN inscripcion i ON i.inscripcion_id = p.inscripcion_id JOIN usuario ue ON ue.id = i.estudiante_id
     WHERE t.referencia = ?`, [referencia]);
  return rows[0] || null;
}

const respuestaTransaccion = (tx) => ({
  referencia: tx.referencia, estado: tx.estado, monto: Number(tx.monto), pasarela: tx.pasarela,
  tipo_pago: tx.tipo_pago, estudiante_nombre: tx.estudiante_nombre, pago_id: tx.pago_id
});

const getTransaccion = async (req, res) => {
  try {
    const tx = await cargarTransaccion(req.params.referencia);
    if (!tx || !(await puedeVerTransaccion(req, tx))) throw new HttpError(404, 'Transacción no encontrada');
    res.json(respuestaTransaccion(tx));
  } catch (error) { responderError(res, error, 'getTransaccion'); }
};

// Al volver del checkout: consulta a la pasarela el estado REAL de la
// transacción (no se confía en lo que diga el navegador).
const confirmarPago = async (req, res) => {
  try {
    const { referencia, id } = req.body;
    let tx = await cargarTransaccion(referencia);
    if (!tx || !(await puedeVerTransaccion(req, tx))) throw new HttpError(404, 'Transacción no encontrada');

    if (tx.pasarela === 'wompi' && tx.estado !== 'aprobada') {
      const idWompi = id || tx.pasarela_transaccion_id;
      if (idWompi) {
        try {
          const remota = await pasarela.consultarTransaccion(idWompi);
          if (remota && remota.reference === tx.referencia) {
            await pagos.procesarResultado({
              referencia: tx.referencia, estado: pasarela.mapearEstado(remota.status),
              pasarelaTransaccionId: remota.id, montoCentavos: remota.amount_in_cents, metodo: remota.payment_method_type
            });
            tx = await cargarTransaccion(referencia);
          }
        } catch (error) {
          // Si Wompi no responde, no se le muestra un error al usuario: el pago queda "en proceso"
          // y la conciliación periódica (o el webhook) lo resolverá.
          console.warn(`No se pudo consultar a Wompi (${referencia}):`, error.message);
        }
      }
    }
    res.json(respuestaTransaccion(tx));
  } catch (error) { responderError(res, error, 'confirmarPago'); }
};

// Webhook de Wompi (público, sin sesión): solo se acepta con checksum válido.
const webhookWompi = async (req, res) => {
  try {
    const evento = req.body;
    if (!pasarela.verificarEvento(evento)) return res.status(401).json({ error: 'Firma inválida' });
    if (evento.event !== 'transaction.updated') return res.json({ ok: true, ignorado: true });

    const t = evento.data?.transaction;
    if (!t?.reference) return res.json({ ok: true, ignorado: true });
    const r = await pagos.procesarResultado({
      referencia: t.reference, estado: pasarela.mapearEstado(t.status), pasarelaTransaccionId: t.id,
      montoCentavos: t.amount_in_cents, metodo: t.payment_method_type
    });
    res.json({ ok: true, ...(r.ignorada ? { ignorado: true } : { estado: r.estado }) });
  } catch (error) { responderError(res, error, 'webhookWompi'); }
};

// SOLO en modo simulado: aprueba o rechaza un pago de prueba. No mueve dinero.
const simularResultado = async (req, res) => {
  try {
    if (pasarela.config().modo !== 'simulado') throw new HttpError(404, 'No disponible');
    const tx = await cargarTransaccion(req.params.referencia);
    if (!tx || tx.pasarela !== 'simulada' || !(await puedeVerTransaccion(req, tx))) throw new HttpError(404, 'Transacción no encontrada');
    const estado = req.body.resultado === 'aprobada' ? 'aprobada' : 'rechazada';
    await pagos.procesarResultado({ referencia: tx.referencia, estado, montoCentavos: Math.round(Number(tx.monto) * 100), metodo: 'SIMULADO' });
    res.json(respuestaTransaccion(await cargarTransaccion(req.params.referencia)));
  } catch (error) { responderError(res, error, 'simularResultado'); }
};

module.exports = {
  getPagos, getPagosEstudiante, createPago, updatePago, deletePago, crearCheckout, pagoManual,
  getTransaccion, confirmarPago, webhookWompi, simularResultado
};
