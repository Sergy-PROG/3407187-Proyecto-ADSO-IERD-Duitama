const nodemailer = require('nodemailer');

// Envío de correos. Modos (MAIL_MODE; por defecto "smtp" si hay SMTP_HOST, si no "consola"):
//  * smtp    : envía por SMTP (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_SECURE)
//  * consola : NO envía; imprime el mensaje en el log (solo desarrollo; en producción falla)
//  * json    : guarda el mensaje en `bandeja` (para las pruebas automáticas)
const bandeja = [];

const modo = () => process.env.MAIL_MODE || (process.env.SMTP_HOST ? 'smtp' : 'consola');
const correoConfigurado = () => ['smtp', 'json'].includes(modo());
const remitente = () => process.env.MAIL_FROM || 'Escuela de Fútbol IERD <no-reply@localhost>';

const escaparHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function crearTransporte() {
  const puerto = Number(process.env.SMTP_PORT) || 587;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: puerto,
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : puerto === 465, // 465 = TLS directo; 587 = STARTTLS
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000
  });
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
