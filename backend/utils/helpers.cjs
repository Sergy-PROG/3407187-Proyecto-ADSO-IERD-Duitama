const { HttpError } = require('./http.cjs');

// Política ÚNICA de contraseña (registro, creación de cuentas por el administrador y restablecimiento).
const PASSWORD_MIN = 8;
function validarPassword(password) {
  if (typeof password !== 'string' || password.length < PASSWORD_MIN) {
    throw new HttpError(400, `La contraseña debe tener al menos ${PASSWORD_MIN} caracteres`);
  }
}

// Formato de pesos colombianos sin depender de ICU: 1234567 -> "$1.234.567"
function formatoCOP(valor) {
  const n = Math.round(Number(valor) || 0);
  return '$' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

// Edad en años cumplidos a partir de 'YYYY-MM-DD'.
function calcularEdad(fechaISO, hoy = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fechaISO || ''))) return null;
  const [a, m, d] = fechaISO.split('-').map(Number);
  let edad = hoy.getFullYear() - a;
  const aunNoCumple = hoy.getMonth() + 1 < m || (hoy.getMonth() + 1 === m && hoy.getDate() < d);
  if (aunNoCumple) edad -= 1;
  return edad;
}

function esFechaISO(valor) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(valor || ''))) return false;
  const [a, m, d] = valor.split('-').map(Number);
  const f = new Date(Date.UTC(a, m - 1, d));
  return f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d;
}

// JSON_ARRAYAGG llega como texto (MariaDB) o ya parseado (MySQL).
function parseJSON(valor, porDefecto = []) {
  if (valor === null || valor === undefined) return porDefecto;
  return typeof valor === 'string' ? JSON.parse(valor) : valor;
}

module.exports = { formatoCOP, calcularEdad, esFechaISO, parseJSON, validarPassword, PASSWORD_MIN };
