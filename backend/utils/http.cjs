const { mapDbError } = require('./dbErrors.cjs');

// Error de negocio con código HTTP (se responde tal cual al cliente).
class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

// Responde cualquier error: de negocio, de la base de datos (triggers,
// duplicados, FKs) o inesperado (500 sin filtrar detalles internos).
function responderError(res, error, contexto = '') {
  if (error instanceof HttpError) {
    return res.status(error.status).json({ error: error.message, ...error.extra });
  }
  const { status, body } = mapDbError(error);
  // Solo los fallos inesperados (500) se registran; rechazos de reglas de
  // negocio (cupo lleno, duplicados...) son respuestas normales, no errores.
  if (status >= 500 && contexto) console.error(`Error en ${contexto}:`, error);
  return res.status(status).json(body);
}

module.exports = { HttpError, responderError };
