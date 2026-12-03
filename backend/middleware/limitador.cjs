// Limitador de intentos en memoria (sin dependencias). Protege el login contra
// adivinar contraseñas y "olvidé mi contraseña" contra el bombardeo de correos.
// Límite conocido: el contador vive en la memoria de UN proceso; con varias
// réplicas del backend habría que moverlo a Redis.
function crearLimitador({ ventanaMs, maximo, clave, mensaje }) {
  const intentos = new Map();
  setInterval(() => {
    const ahora = Date.now();
    for (const [k, e] of intentos) if (e.reinicia <= ahora) intentos.delete(k);
  }, ventanaMs).unref();

  return (req, res, next) => {
    // Las pruebas automáticas hacen muchos logins seguidos: solo se activa si se pide.
    if (process.env.NODE_ENV === 'test' && process.env.RATE_LIMIT_ACTIVO !== 'true') return next();

    const k = clave(req);
    const ahora = Date.now();
    let e = intentos.get(k);
    if (!e || e.reinicia <= ahora) {
      e = { n: 0, reinicia: ahora + ventanaMs };
      intentos.set(k, e);
    }
    e.n += 1;
    if (e.n > maximo) {
      res.set('Retry-After', String(Math.ceil((e.reinicia - ahora) / 1000)));
      return res.status(429).json({ error: mensaje });
    }
    next();
  };
}

const correoDe = (req) => String(req.body?.email || '').trim().toLowerCase();
const MENSAJE = 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';

const limitarLogin = crearLimitador({ ventanaMs: 15 * 60 * 1000, maximo: 10, clave: (req) => `login:${req.ip}:${correoDe(req)}`, mensaje: MENSAJE });
const limitarOlvidoClave = crearLimitador({ ventanaMs: 15 * 60 * 1000, maximo: 5, clave: (req) => `olvido:${req.ip}:${correoDe(req)}`, mensaje: MENSAJE });
const limitarRestablecer = crearLimitador({ ventanaMs: 15 * 60 * 1000, maximo: 10, clave: (req) => `reset:${req.ip}`, mensaje: MENSAJE });

module.exports = { crearLimitador, limitarLogin, limitarOlvidoClave, limitarRestablecer };
