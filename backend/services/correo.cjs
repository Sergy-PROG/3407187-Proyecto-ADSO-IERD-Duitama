const nodemailer = require('nodemailer');

// Envío de correos. Modos (MAIL_MODE; por defecto "brevo" si hay BREVO_API_KEY, "smtp" si hay SMTP_HOST, si no "consola"):
//  * brevo   : envía por API HTTP de Brevo (puerto 443 HTTPS, ideal para Railway)
//  * smtp    : envía por SMTP (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_SECURE)
//  * consola : NO envía; imprime el mensaje en el log (solo desarrollo; en producción falla)
//  * json    : guarda el mensaje en `bandeja` (para las pruebas automáticas)
const bandeja = [];

const modo = () => process.env.MAIL_MODE || (process.env.BREVO_API_KEY ? 'brevo' : (process.env.SMTP_HOST ? 'smtp' : 'consola'));
const correoConfigurado = () => ['smtp', 'brevo', 'json'].includes(modo());
const remitente = () => process.env.MAIL_FROM || 'Escuela de Fútbol IERD <no-reply@localhost>';

const escaparHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function parsearRemitente(valor) {
  const match = String(valor).match(/^(.*?)<([^>]+)>$/);
  if (match) return { name: match[1].trim() || 'Escuela de Fútbol IERD', email: match[2].trim() };
  return { name: 'Escuela de Fútbol IERD', email: String(valor).trim() };
}

function crearTransporte() {
  const puerto = Number(process.env.SMTP_PORT) || 587;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: puerto,
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : puerto === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000
  });
}

async function enviarPorBrevo({ from, to, subject, text, html }) {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': process.env.BREVO_API_KEY
    },
    body: JSON.stringify({
      sender: parsearRemitente(from),
      to: [{ email: to }],
      subject,
      textContent: text,
      htmlContent: html
    }),
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) {
    const detalle = await res.text();
    throw new Error(`Brevo API ${res.status}: ${detalle}`);
  }
  const data = await res.json();
  return { modo: 'brevo', id: data.messageId };
}

async function enviarCorreo({ to, subject, text, html }) {
  const m = modo();
  const mensaje = { from: remitente(), to, subject, text, html };

  if (m === 'json') {
    bandeja.push(mensaje);
    return { modo: m };
  }
  if (m === 'consola') {
    if (process.env.NODE_ENV === 'production') throw new Error('SMTP no configurado (define SMTP_HOST, SMTP_USER y SMTP_PASS)');
    console.log(`[correo:consola] Para: ${to} | Asunto: ${subject}\n${text}\n`);
    return { modo: m };
  }
  if (m === 'brevo') {
    return enviarPorBrevo(mensaje);
  }
  const info = await crearTransporte().sendMail(mensaje);
  return { modo: m, id: info.messageId };
}

function plantillaRestablecer({ nombre, enlace, minutos }) {
  const saludo = nombre ? `Hola ${nombre},` : 'Hola,';
  const text = `${saludo}

Recibimos una solicitud para restablecer la contraseña de tu cuenta en la Escuela de Fútbol IERD Duitama.

Abre este enlace para elegir una contraseña nueva (vence en ${minutos} minutos y solo sirve una vez):
${enlace}

Si tú no lo solicitaste, ignora este mensaje: tu contraseña actual sigue funcionando.`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:auto;color:#222">
  <h2 style="color:#1B5E20;margin-bottom:4px">Escuela de Fútbol IERD Duitama</h2>
  <p>${escaparHtml(saludo)}</p>
  <p>Recibimos una solicitud para restablecer la contraseña de tu cuenta.</p>
  <p style="margin:28px 0"><a href="${escaparHtml(enlace)}" style="background:#1B5E20;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:bold">Elegir una contraseña nueva</a></p>
  <p style="font-size:13px;color:#555">El enlace vence en ${minutos} minutos y solo sirve una vez. Si el botón no funciona, copia esta dirección en tu navegador:<br><span style="word-break:break-all">${escaparHtml(enlace)}</span></p>
  <p style="font-size:13px;color:#555">Si tú no lo solicitaste, ignora este mensaje: tu contraseña actual sigue funcionando.</p>
</div>`;
  return { subject: 'Restablece tu contraseña — Escuela de Fútbol IERD', text, html };
}

function plantillaContrasenaCambiada({ nombre }) {
  const saludo = nombre ? `Hola ${nombre},` : 'Hola,';
  const text = `${saludo}

La contraseña de tu cuenta en la Escuela de Fútbol IERD Duitama se cambió hace un momento.
Si fuiste tú, no tienes que hacer nada. Si NO fuiste tú, restablece tu contraseña de inmediato y avisa a la escuela.`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:auto;color:#222">
  <h2 style="color:#1B5E20">Escuela de Fútbol IERD Duitama</h2>
  <p>${escaparHtml(saludo)}</p>
  <p>La contraseña de tu cuenta se cambió hace un momento. Si fuiste tú, no tienes que hacer nada.</p>
  <p><strong>Si no fuiste tú</strong>, restablece tu contraseña de inmediato y avisa a la escuela.</p>
</div>`;
  return { subject: 'Tu contraseña fue cambiada — Escuela de Fútbol IERD', text, html };
}

const enviarRestablecimiento = (datos) => enviarCorreo({ to: datos.to, ...plantillaRestablecer(datos) });
const enviarContrasenaCambiada = (datos) => enviarCorreo({ to: datos.to, ...plantillaContrasenaCambiada(datos) });

module.exports = {
  bandeja, modo, correoConfigurado, enviarCorreo, escaparHtml, enviarRestablecimiento, enviarContrasenaCambiada,
  plantillaRestablecer, plantillaContrasenaCambiada
};
