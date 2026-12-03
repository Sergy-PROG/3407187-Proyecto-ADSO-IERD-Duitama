// Las columnas DATE llegan del backend como 'YYYY-MM-DD'. new Date('2026-09-15')
// lo interpreta como medianoche UTC y en Colombia (UTC-5) se vería como el 14.
// Estas utilidades construyen la fecha LOCAL para evitar ese desfase.
export function parseFecha(valor) {
  if (!valor) return null;
  // 'YYYY-MM-DD' o 'YYYY-MM-DD HH:MM[:SS]' (sin zona horaria): se toma como hora local
  const m = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(valor);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] || 0), Number(m[5] || 0), Number(m[6] || 0));
  const f = new Date(valor);
  return Number.isNaN(f.getTime()) ? null : f;
}

export function formatFecha(valor, opciones = { day: '2-digit', month: 'short', year: 'numeric' }) {
  const f = parseFecha(valor);
  return f ? f.toLocaleDateString('es-CO', opciones) : '—';
}

export function formatFechaHora(valor) {
  return formatFecha(valor, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function hoyISO() {
  const f = new Date();
  const mm = String(f.getMonth() + 1).padStart(2, '0');
  const dd = String(f.getDate()).padStart(2, '0');
  return `${f.getFullYear()}-${mm}-${dd}`;
}

export function calcularEdad(fechaISO) {
  const nac = parseFecha(fechaISO);
  if (!nac) return null;
  const hoy = new Date();
  let edad = hoy.getFullYear() - nac.getFullYear();
  const aunNoCumple = hoy.getMonth() < nac.getMonth() || (hoy.getMonth() === nac.getMonth() && hoy.getDate() < nac.getDate());
  if (aunNoCumple) edad -= 1;
  return edad;
}

export function formatCOP(valor) {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(Number(valor) || 0);
}
