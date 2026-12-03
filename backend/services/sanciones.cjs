const pool = require('../config/database.cjs');
const correo = require('./correo.cjs');

// Una sanción BLOQUEA el acceso mientras esté activa, no sea una advertencia
// y ya haya comenzado y no haya vencido.
const VIGENTE_SQL = "s.estado = 'activa' AND s.tipo <> 'advertencia' AND s.fecha_inicio <= NOW() AND (s.fecha_fin IS NULL OR s.fecha_fin > NOW())";

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const fechaLarga = (texto) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(texto || ''));
  return m ? `${Number(m[3])} de ${MESES[Number(m[2]) - 1]} de ${m[1]}` : '';
};

// Estado de acceso de una cuenta: existe, activa/inactiva y la sanción vigente más
// restrictiva (si hay). Se consulta en el login y en CADA petición autenticada, por
// eso una sanción nueva corta también las sesiones que ya estaban abiertas.
async function estadoDeAcceso(usuarioId, db = pool) {
  const [rows] = await db.query(
    `SELECT u.estado, s.sancion_id, s.tipo, DATE_FORMAT(s.fecha_fin, '%Y-%m-%d %H:%i:%s') AS fecha_fin, n.codigo, n.titulo
     FROM usuario u
     LEFT JOIN sancion s ON s.usuario_id = u.id AND ${VIGENTE_SQL}
     LEFT JOIN norma n ON n.norma_id = s.norma_id
     WHERE u.id = ?
     ORDER BY (s.tipo = 'bloqueo_definitivo') DESC, s.fecha_fin DESC
     LIMIT 1`,
    [usuarioId]);
  if (!rows.length) return { existe: false };
  const r = rows[0];
  return {
    existe: true,
    estado: r.estado,
    sancion: r.sancion_id ? { sancion_id: r.sancion_id, tipo: r.tipo, fecha_fin: r.fecha_fin, codigo: r.codigo, titulo: r.titulo } : null
  };
}

// Mensaje para el usuario sancionado: dice la norma y la vigencia, NO los hechos
// internos del caso.
function mensajeSuspension(s) {
  const norma = `la norma ${s.codigo} («${s.titulo}»)`;
  const contacto = 'Si crees que es un error o quieres presentar tus descargos, comunícate con la escuela.';
  return s.tipo === 'bloqueo_definitivo'
    ? `Tu cuenta fue bloqueada por incumplir ${norma}. ${contacto}`
    : `Tu cuenta está suspendida hasta el ${fechaLarga(s.fecha_fin)} por incumplir ${norma}. ${contacto}`;
}

const respuestaSuspension = (s) => ({
  success: false,
  code: 'CUENTA_SUSPENDIDA',
  error: mensajeSuspension(s),
  detalle: { tipo: s.tipo, hasta: s.fecha_fin, norma: { codigo: s.codigo, titulo: s.titulo } }
});

// A quién se avisa: al propio usuario; si es un estudiante (su correo es interno),
// a sus acudientes vinculados.
async function destinatarios(usuarioId, db = pool) {
  const [[u]] = await db.query('SELECT email, rol FROM usuario WHERE id = ?', [usuarioId]);
  if (!u) return [];
  if (u.rol !== 'estudiante') return [u.email];
  const [rows] = await db.query(
    `SELECT a.email FROM estudiante_acudiente ea JOIN usuario a ON a.id = ea.acudiente_id
     WHERE ea.estudiante_id = ? AND ea.activo = TRUE`, [usuarioId]);
  return rows.map((r) => r.email);
}

const TEXTO_TIPO = { advertencia: 'una advertencia', suspension_temporal: 'una suspensión temporal de la cuenta', bloqueo_definitivo: 'el bloqueo de la cuenta' };

// Aviso por correo (debido proceso: el afectado debe enterarse y poder responder).
// Un fallo de correo no deshace la sanción: se registra en el log.
async function notificar(evento, s) {
  try {
    const para = await destinatarios(s.usuario_id);
    const { escaparHtml } = correo;
    for (const to of para) {
      const esCreada = evento === 'creada';
      const subject = esCreada ? 'Se registró una medida sobre una cuenta — Escuela de Fútbol IERD' : 'Se levantó una medida sobre una cuenta — Escuela de Fútbol IERD';
      const lineas = esCreada
        ? [`Se aplicó ${TEXTO_TIPO[s.tipo]} a la cuenta de ${s.usuario_nombre} por incumplir la norma ${s.norma_codigo} («${s.norma_titulo}»).`,
          s.fecha_fin ? `Vigente hasta el ${fechaLarga(s.fecha_fin)}.` : (s.tipo === 'bloqueo_definitivo' ? 'La medida rige hasta que un administrador la revoque.' : ''),
          `Hechos registrados: ${s.motivo}`,
          'Tienes derecho a presentar tus descargos: respóndenos o comunícate con la escuela dentro de los 3 días hábiles siguientes. La medida será revisada con tu versión de los hechos.']
        : [`Se levantó la medida (${TEXTO_TIPO[s.tipo]}) aplicada a la cuenta de ${s.usuario_nombre} por la norma ${s.norma_codigo}.`,
          `Motivo: ${s.motivo_revocacion}`];
      const text = `Hola,\n\n${lineas.filter(Boolean).join('\n\n')}\n\nEscuela de Fútbol IERD Duitama`;
      const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:auto;color:#222"><h2 style="color:#1B5E20">Escuela de Fútbol IERD Duitama</h2>${lineas.filter(Boolean).map((l) => `<p>${escaparHtml(l)}</p>`).join('')}</div>`;
      await correo.enviarCorreo({ to, subject, text, html });
    }
  } catch (error) {
    console.error('No se pudo enviar el aviso de sanción:', error.message);
  }
}

module.exports = { VIGENTE_SQL, fechaLarga, estadoDeAcceso, mensajeSuspension, respuestaSuspension, notificar };
