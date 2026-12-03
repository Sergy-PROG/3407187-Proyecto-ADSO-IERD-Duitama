const jwt = require('jsonwebtoken');
const pool = require('../config/database.cjs');
const { situacionEstudiante } = require('../services/acceso.cjs');
const { estadoDeAcceso, respuestaSuspension } = require('../services/sanciones.cjs');
require('dotenv').config({ quiet: true });

const esStaff = (rol) => rol === 'administrador' || rol === 'profesor';

function leerToken(req) {
  return req.header('Authorization')?.replace('Bearer ', '');
}

// Valida el token Y el estado ACTUAL de la cuenta: una sanción nueva (o inactivar la
// cuenta) corta de inmediato las sesiones que ya estaban abiertas, sin esperar a que
// venza el token.
const authMiddleware = async (req, res, next) => {
  const token = leerToken(req);
  if (!token) return res.status(401).json({ success: false, error: 'No autorizado' });
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (_error) {
    return res.status(401).json({ success: false, error: 'Token inválido' });
  }
  try {
    const acceso = await estadoDeAcceso(decoded.id);
    if (!acceso.existe) return res.status(401).json({ success: false, error: 'Token inválido' });
    if (acceso.estado === 'inactivo') {
      return res.status(403).json({ success: false, code: 'CUENTA_INACTIVA', error: 'Tu cuenta está inactiva. Comunícate con la escuela.' });
    }
    if (acceso.sancion) return res.status(403).json(respuestaSuspension(acceso.sancion));
  } catch (error) {
    console.error('Error verificando el estado de la cuenta:', error);
    return res.status(500).json({ success: false, error: 'Error del servidor' });
  }
  req.userId = decoded.id;
  req.userRole = decoded.rol;
  req.userEmail = decoded.email;
  next();
};

// Si hay token válido identifica al usuario; si no, deja pasar como anónimo.
const optionalAuth = (req, _res, next) => {
  const token = leerToken(req);
  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      req.userId = decoded.id;
      req.userRole = decoded.rol;
    } catch (_error) { /* anónimo */ }
  }
  next();
};

const adminOnly = (req, res, next) => {
  if (req.userRole !== 'administrador') return res.status(403).json({ success: false, error: 'Acceso denegado' });
  next();
};

const profesorOnly = (req, res, next) => {
  if (!esStaff(req.userRole)) return res.status(403).json({ success: false, error: 'Acceso denegado' });
  next();
};

const acudienteOnly = (req, res, next) => {
  if (req.userRole !== 'acudiente') return res.status(403).json({ success: false, error: 'Acceso denegado' });
  next();
};

async function esAcudienteVinculado(acudienteId, estudianteId, db = pool) {
  const [rows] = await db.query(
    'SELECT 1 FROM estudiante_acudiente WHERE acudiente_id = ? AND estudiante_id = ? AND activo = TRUE LIMIT 1',
    [acudienteId, estudianteId]
  );
  return rows.length > 0;
}

// ¿Puede este usuario ver los datos de este estudiante? (staff, el propio
// estudiante, o un acudiente vinculado y activo)
async function esPropietarioOStaff(req, estudianteId) {
  if (esStaff(req.userRole)) return true;
  if (req.userRole === 'estudiante') return req.userId === estudianteId;
  if (req.userRole === 'acudiente') return esAcudienteVinculado(req.userId, estudianteId);
  return false;
}

// Solo verifica pertenencia (sirve para PAGAR: un hijo con pago pendiente
// debe poder consultarse y pagarse aunque todavía no tenga acceso).
const propietarioOStaff = async (req, res, next) => {
  const estudianteId = Number(req.params.estudianteId || req.params.id);
  if (!estudianteId) return res.status(400).json({ success: false, error: 'Falta el identificador del estudiante' });
  try {
    if (!(await esPropietarioOStaff(req, estudianteId))) {
      return res.status(403).json({ success: false, error: 'Acceso denegado' });
    }
    req.estudianteId = estudianteId;
    next();
  } catch (error) {
    console.error('Error en propietarioOStaff:', error);
    res.status(500).json({ success: false, error: 'Error del servidor' });
  }
};

// Pertenencia + pagos al día. Es el "candado": aunque alguien llame la API
// directo (sin pasar por la pantalla) no ve la información del estudiante
// mientras su inscripción no esté activa.
const accesoEstudiante = async (req, res, next) => {
  const estudianteId = Number(req.params.estudianteId || req.params.id);
  if (!estudianteId) return res.status(400).json({ success: false, error: 'Falta el identificador del estudiante' });
  try {
    if (!(await esPropietarioOStaff(req, estudianteId))) {
      return res.status(403).json({ success: false, error: 'Acceso denegado' });
    }
    req.estudianteId = estudianteId;
    if (esStaff(req.userRole)) return next();

    const situacion = await situacionEstudiante(estudianteId);
    if (!situacion.activo) {
      return res.status(403).json({
        success: false, code: 'ACCESO_BLOQUEADO', situacion: situacion.situacion,
        error: situacion.mensaje, detalle: { resumen: situacion.resumen, siguiente_pago: situacion.siguiente_pago }
      });
    }
    next();
  } catch (error) {
    console.error('Error en accesoEstudiante:', error);
    res.status(500).json({ success: false, error: 'Error del servidor' });
  }
};

module.exports = {
  esStaff, authMiddleware, optionalAuth, adminOnly, profesorOnly, acudienteOnly,
  esAcudienteVinculado, esPropietarioOStaff, propietarioOStaff, accesoEstudiante
};
