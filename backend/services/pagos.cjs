const crypto = require('crypto');
const pool = require('../config/database.cjs');
const pasarela = require('./pasarela.cjs');
const { esAcudienteVinculado } = require('../middleware/auth.cjs');
const { HttpError } = require('../utils/http.cjs');
const { formatoCOP } = require('../utils/helpers.cjs');

const montoMinimo = () => Number(process.env.PAGO_MONTO_MINIMO) || 5000;

const referenciaNueva = (prefijo) =>
  `${prefijo}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

// Un pago con su saldo y su contexto (tipo, inscripción, estudiante).
async function cargarPago(pagoId, db = pool) {
  const [rows] = await db.query(
    `SELECT v.pago_id, v.inscripcion_id, v.tipo_pago_id, t.nombre AS tipo_pago, t.orden,
            t.requerido_acceso, v.monto, v.pagado, v.falta, v.estado, v.fecha_vencimiento,
            i.estudiante_id, i.estado AS estado_inscripcion, ue.nombre AS estudiante_nombre
     FROM vista_saldo_pago v
     JOIN tipo_pago t ON t.tipo_pago_id = v.tipo_pago_id
     JOIN inscripcion i ON i.inscripcion_id = v.inscripcion_id
     JOIN usuario ue ON ue.id = i.estudiante_id
     WHERE v.pago_id = ?`,
    [pagoId]
  );
  if (!rows.length) return null;
  const p = rows[0];
  return { ...p, monto: Number(p.monto), pagado: Number(p.pagado), falta: Number(p.falta), requerido_acceso: Boolean(p.requerido_acceso) };
}

async function validarPermisoSobrePago(usuario, pago) {
  if (usuario.rol === 'administrador') return;
  if (usuario.rol === 'acudiente' && (await esAcudienteVinculado(usuario.id, pago.estudiante_id))) return;
  throw new HttpError(403, 'Acceso denegado');
}

// Crea las obligaciones de cobro iniciales de una inscripción: una por cada
// tipo de pago "requerido para el acceso" con valor mayor a cero.
async function crearObligacionesIniciales(conn, inscripcionId) {
  const [tipos] = await conn.query(
    'SELECT tipo_pago_id, valor_base FROM tipo_pago WHERE requerido_acceso = TRUE AND valor_base > 0 ORDER BY orden'
  );
  for (const t of tipos) {
    await conn.query(
      'INSERT INTO pago (inscripcion_id, tipo_pago_id, monto) VALUES (?, ?, ?)',
      [inscripcionId, t.tipo_pago_id, t.valor_base]
    );
  }
  // Si no hay nada que cobrar, la inscripción queda activa de una vez.
  await conn.query('CALL sp_actualizar_estado_inscripcion(?)', [inscripcionId]);
  return tipos.length;
}

// Inicia un pago (total o abono): valida el monto contra el saldo, registra la
// transacción como pendiente y devuelve la URL a la que se envía al usuario.
async function iniciarCheckout({ pagoId, monto, usuario }) {
  const pago = await cargarPago(pagoId);
  if (!pago) throw new HttpError(404, 'Pago no encontrado');
  await validarPermisoSobrePago(usuario, pago);

  if (['retirada', 'finalizada'].includes(pago.estado_inscripcion)) {
    throw new HttpError(409, 'La inscripción asociada ya no admite pagos');
  }
  if (pago.falta <= 0) throw new HttpError(409, 'Este pago ya está completo');

  const minimo = Math.min(montoMinimo(), pago.falta);
  const valor = monto === undefined || monto === null || monto === '' ? pago.falta : Number(monto);
  if (!Number.isFinite(valor) || valor <= 0) throw new HttpError(400, 'El monto del pago no es válido');
  const montoFinal = Math.round(valor * 100) / 100;
  if (montoFinal > pago.falta + 0.001) {
    throw new HttpError(400, `El monto supera lo que falta por pagar (${formatoCOP(pago.falta)})`);
  }
  if (montoFinal + 0.001 < minimo) {
    throw new HttpError(400, `El monto mínimo por pago es ${formatoCOP(minimo)}`);
  }

  // Orden obligatorio: no se puede pagar la matrícula si falta la inscripción.
  if (pago.requerido_acceso) {
    const [previos] = await pool.query(
      `SELECT t.nombre FROM vista_saldo_pago v
       JOIN tipo_pago t ON t.tipo_pago_id = v.tipo_pago_id
       WHERE v.inscripcion_id = ? AND t.requerido_acceso = TRUE AND t.orden < ? AND v.falta > 0
       ORDER BY t.orden LIMIT 1`,
      [pago.inscripcion_id, pago.orden]
    );
    if (previos.length) {
      throw new HttpError(409, `Primero debes completar el pago de la ${previos[0].nombre === 'inscripcion' ? 'inscripción' : previos[0].nombre}`);
    }
  }

  pasarela.validarConfiguracion();
  const referencia = referenciaNueva('ESC');
  await pool.query(
    `INSERT INTO transaccion_pago (pago_id, usuario_id, referencia, monto, estado, pasarela)
     VALUES (?, ?, ?, ?, 'pendiente', ?)`,
    [pagoId, usuario.id, referencia, montoFinal, pasarela.nombrePasarela()]
  );
  const checkout = pasarela.crearCheckout({ referencia, monto: montoFinal, email: usuario.email });
  return { referencia, monto: montoFinal, pago_id: pagoId, ...checkout };
}

// Aplica el resultado informado por la pasarela (webhook, retorno del checkout
// o simulación). Es IDEMPOTENTE: procesar dos veces el mismo resultado no
// acredita el dinero dos veces. Valida que el monto coincida con el registrado.
async function procesarResultado({ referencia, estado, pasarelaTransaccionId = null, montoCentavos = null, metodo = null }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM transaccion_pago WHERE referencia = ? FOR UPDATE', [referencia]);
    if (!rows.length) {
      await conn.rollback();
      return { ignorada: true };
    }
    const tx = rows[0];

    if (tx.estado === 'aprobada') {            // ya acreditada: no se repite
      await conn.commit();
      return { estado: 'aprobada', yaProcesada: true, transaccion: tx };
    }

    let estadoFinal = estado;
    let motivo = null;
    if (montoCentavos !== null && Math.round(Number(tx.monto) * 100) !== Number(montoCentavos)) {
      estadoFinal = 'error';                   // el monto pagado no es el solicitado
      motivo = 'monto_no_coincide';
    }

    await conn.query(
      `UPDATE transaccion_pago
       SET estado = ?, pasarela_transaccion_id = COALESCE(?, pasarela_transaccion_id), metodo = COALESCE(?, metodo)
       WHERE transaccion_id = ?`,
      [estadoFinal, pasarelaTransaccionId, metodo, tx.transaccion_id]
    );
    await conn.commit();
    return { estado: estadoFinal, motivo, transaccion: { ...tx, estado: estadoFinal } };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

// Pago recibido por fuera de la plataforma (efectivo/transferencia a la
// cuenta del colegio) registrado por el administrador.
async function registrarPagoManual({ pagoId, monto, metodo, usuario }) {
  const pago = await cargarPago(pagoId);
  if (!pago) throw new HttpError(404, 'Pago no encontrado');
  if (pago.falta <= 0) throw new HttpError(409, 'Este pago ya está completo');
  const valor = monto === undefined || monto === null || monto === '' ? pago.falta : Number(monto);
  if (!Number.isFinite(valor) || valor <= 0 || valor > pago.falta + 0.001) {
    throw new HttpError(400, `El monto debe ser mayor a 0 y no superar lo que falta (${formatoCOP(pago.falta)})`);
  }
  const referencia = referenciaNueva('MAN');
  await pool.query(
    `INSERT INTO transaccion_pago (pago_id, usuario_id, referencia, monto, estado, pasarela, metodo)
     VALUES (?, ?, ?, ?, 'aprobada', 'manual', ?)`,
    [pagoId, usuario.id, referencia, Math.round(valor * 100) / 100, metodo || 'efectivo/transferencia']
  );
  return { referencia };
}

// Marca como vencidas las obligaciones con fecha límite pasada. El trigger
// de `pago` suspende la inscripción correspondiente.
async function marcarVencidos() {
  const [resultado] = await pool.query(
    `UPDATE pago SET estado = 'vencido'
     WHERE estado = 'pendiente' AND fecha_vencimiento IS NOT NULL AND fecha_vencimiento < CURRENT_DATE`
  );
  return resultado.affectedRows;
}

// Conciliación: vuelve a preguntarle a Wompi por las transacciones que quedaron
// "en proceso" (ej. el webhook nunca llegó o el usuario cerró la pestaña). Solo
// revisa las que ya tienen id de Wompi y son recientes. Devuelve cuántas cambiaron de estado.
async function reconciliarPendientes() {
  if (pasarela.config().modo !== 'wompi') return 0;
  const [filas] = await pool.query(
    `SELECT referencia, pasarela_transaccion_id FROM transaccion_pago
     WHERE pasarela = 'wompi' AND estado = 'pendiente' AND pasarela_transaccion_id IS NOT NULL
       AND created_at > NOW() - INTERVAL 3 DAY
     ORDER BY transaccion_id LIMIT 100`);
  let cambiadas = 0;
  for (const f of filas) {
    try {
      const remota = await pasarela.consultarTransaccion(f.pasarela_transaccion_id);
      if (!remota || remota.reference !== f.referencia) continue;
      const r = await procesarResultado({
        referencia: f.referencia, estado: pasarela.mapearEstado(remota.status),
        pasarelaTransaccionId: remota.id, montoCentavos: remota.amount_in_cents, metodo: remota.payment_method_type
      });
      if (r.estado && r.estado !== 'pendiente') cambiadas += 1;
    } catch (error) {
      console.warn(`No se pudo conciliar ${f.referencia}:`, error.message);
    }
  }
  return cambiadas;
}

module.exports = {
  cargarPago, crearObligacionesIniciales, iniciarCheckout, procesarResultado,
  registrarPagoManual, marcarVencidos, reconciliarPendientes, validarPermisoSobrePago, montoMinimo
};
