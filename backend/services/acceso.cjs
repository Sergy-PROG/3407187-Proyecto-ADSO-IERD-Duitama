const pool = require('../config/database.cjs');
const { formatoCOP } = require('../utils/helpers.cjs');

const NOMBRE_HUMANO = { inscripcion: 'inscripción', matricula: 'matrícula' };
const humano = (nombre) => NOMBRE_HUMANO[nombre] || nombre;
const capitalizar = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const conArticulo = (nombre) => (NOMBRE_HUMANO[nombre] ? `la ${humano(nombre)}` : humano(nombre));

// Inscripción "vigente" de un estudiante: la activa; si no, la suspendida,
// la pendiente... (la más relevante primero).
async function inscripcionVigente(estudianteId, db = pool) {
  const [rows] = await db.query(
    `SELECT i.inscripcion_id, i.estado, i.curso_id, i.fecha_inscripcion,
            c.nombre_grupo, cat.categoria_id, cat.nombre AS categoria_nombre
     FROM inscripcion i
     JOIN curso c ON c.curso_id = i.curso_id
     JOIN categoria cat ON cat.categoria_id = c.categoria_id
     WHERE i.estudiante_id = ?
     ORDER BY FIELD(i.estado, 'activa', 'suspendida', 'pendiente', 'finalizada', 'retirada'),
              i.fecha_inscripcion DESC, i.inscripcion_id DESC
     LIMIT 1`,
    [estudianteId]
  );
  return rows[0] || null;
}

// Obligaciones de una inscripción con su saldo (vista_saldo_pago).
async function pagosDeInscripcion(inscripcionId, db = pool) {
  const [rows] = await db.query(
    `SELECT v.pago_id, v.inscripcion_id, v.tipo_pago_id, t.nombre AS tipo_pago, t.orden,
            t.requerido_acceso, v.monto, v.pagado, v.falta, v.estado,
            v.fecha_vencimiento, v.fecha_pago
     FROM vista_saldo_pago v
     JOIN tipo_pago t ON t.tipo_pago_id = v.tipo_pago_id
     WHERE v.inscripcion_id = ?
     ORDER BY t.orden, v.pago_id`,
    [inscripcionId]
  );
  return rows.map((p) => ({
    ...p,
    monto: Number(p.monto),
    pagado: Number(p.pagado),
    falta: Number(p.falta),
    requerido_acceso: Boolean(p.requerido_acceso)
  }));
}

function resumir(pagos) {
  const total = pagos.reduce((s, p) => s + p.monto, 0);
  const pagado = pagos.reduce((s, p) => s + Math.min(p.pagado, p.monto), 0);
  return { total, pagado, falta: Math.max(total - pagado, 0) };
}

// Regla de negocio central: ¿puede entrar este estudiante y qué mensaje se
// le muestra? (Función pura: recibe la inscripción y sus pagos.)
function evaluarAcceso(inscripcion, pagos) {
  const resumen = resumir(pagos);

  if (!inscripcion) {
    return {
      activo: false, situacion: 'SIN_INSCRIPCION', resumen, siguiente_pago: null,
      mensaje: 'Todavía no tiene una inscripción. El acudiente debe inscribirlo desde su cuenta.'
    };
  }

  const base = { resumen, siguiente_pago: null };

  switch (inscripcion.estado) {
    case 'activa':
      return { ...base, activo: true, situacion: 'ACTIVA', mensaje: 'Acceso habilitado.' };

    case 'suspendida': {
      const vencidos = pagos.filter((p) => p.estado === 'vencido');
      const deuda = vencidos.reduce((s, p) => s + p.falta, 0);
      const primero = vencidos[0] || null;
      return {
        ...base, activo: false, situacion: 'MORA',
        siguiente_pago: primero && { pago_id: primero.pago_id, tipo_pago: primero.tipo_pago, falta: primero.falta },
        mensaje: `Tiene pagos vencidos por ${formatoCOP(deuda)}. Debe ponerse al día para recuperar el acceso.`
      };
    }

    case 'retirada':
      return { ...base, activo: false, situacion: 'RETIRADA', mensaje: 'La inscripción fue retirada. Comunícate con la escuela.' };

    case 'finalizada':
      return { ...base, activo: false, situacion: 'FINALIZADA', mensaje: 'El ciclo de esta inscripción ya finalizó. Comunícate con la escuela para inscribirte de nuevo.' };

    default: { // 'pendiente'
      const requeridos = pagos.filter((p) => p.requerido_acceso);
      const faltantes = requeridos.filter((p) => p.estado !== 'pagado');
      const siguiente = faltantes[0];
      if (!siguiente) {
        return { ...base, activo: false, situacion: 'PENDIENTE_ACTIVACION', mensaje: 'La inscripción está pendiente de activación por parte de la escuela.' };
      }
      const yaPagados = requeridos
        .filter((p) => p.estado === 'pagado')
        .map((p) => `${capitalizar(humano(p.tipo_pago))} pagada ✓.`)
        .join(' ');
      const detalle = siguiente.pagado > 0
        ? `De ${conArticulo(siguiente.tipo_pago)} se han pagado ${formatoCOP(siguiente.pagado)}; faltan ${formatoCOP(siguiente.falta)}.`
        : `Falta pagar ${conArticulo(siguiente.tipo_pago)} (${formatoCOP(siguiente.falta)}).`;
      return {
        ...base, activo: false,
        situacion: `PENDIENTE_${String(siguiente.tipo_pago).toUpperCase()}`,
        siguiente_pago: { pago_id: siguiente.pago_id, tipo_pago: siguiente.tipo_pago, falta: siguiente.falta },
        mensaje: `${yaPagados ? yaPagados + ' ' : ''}${detalle}`
      };
    }
  }
}

async function situacionEstudiante(estudianteId, db = pool) {
  const inscripcion = await inscripcionVigente(estudianteId, db);
  const pagos = inscripcion ? await pagosDeInscripcion(inscripcion.inscripcion_id, db) : [];
  return { ...evaluarAcceso(inscripcion, pagos), inscripcion, pagos };
}

module.exports = { inscripcionVigente, pagosDeInscripcion, evaluarAcceso, situacionEstudiante, resumir };
