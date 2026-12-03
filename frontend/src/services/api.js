const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

function getToken() {
  return localStorage.getItem('ierd_token') || sessionStorage.getItem('ierd_token');
}

// Error de la API con el detalle que manda el backend: `code` (ej.
// ACCESO_BLOQUEADO), `status` HTTP y `data` (cuerpo completo de la respuesta).
export class ApiError extends Error {
  constructor(message, { status, code, data } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

function cerrarSesionForzada(data) {
  for (const almacen of [localStorage, sessionStorage]) {
    almacen.removeItem('ierd_session');
    almacen.removeItem('ierd_token');
  }
  sessionStorage.setItem('ierd_flash', JSON.stringify({
    titulo: data.code === 'CUENTA_SUSPENDIDA' ? '🚫 Tu sesión se cerró: cuenta suspendida' : '⚠️ Tu sesión se cerró: cuenta inactiva',
    mensaje: data.error,
    pie: 'Para presentar tus descargos o aclarar tu situación, comunícate con la escuela.'
  }));
  if (window.location.pathname !== '/login') window.location.assign('/login');
}

async function request(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new ApiError('No se pudo conectar con el servidor. Verifica tu conexión.', { status: 0 });
  }

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    // La cuenta fue suspendida o inactivada con la sesión abierta: se cierra y se explica el motivo
    if (token && ['CUENTA_SUSPENDIDA', 'CUENTA_INACTIVA'].includes(data?.code)) cerrarSesionForzada(data);
    throw new ApiError((data && (data.error || data.message)) || `Error HTTP ${res.status}`, {
      status: res.status, code: data?.code, data
    });
  }
  return data;
}

// Lecturas de listados para pantallas de administración: si fallan, la
// pantalla muestra "sin datos" en vez de romperse (el error queda en consola).
async function lista(path) {
  try {
    return await request(path);
  } catch (error) {
    console.error(`Error consultando ${path}:`, error.message);
    return [];
  }
}

const qs = (params = {}) => {
  const q = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  return q ? `?${q}` : '';
};
const post = (path, body) => request(path, { method: 'POST', body });
const put = (path, body) => request(path, { method: 'PUT', body });
const del = (path) => request(path, { method: 'DELETE' });

export const api = {
  // ===== Autenticación =====
  login: (email, password) => post('/auth/login', { email, password }),
  register: (payload) => post('/auth/register', payload),
  getProfile: () => request('/auth/profile'),
  updateProfile: (data) => put('/auth/profile', data),
  getHistorialFoto: () => lista('/auth/profile/fotos'),
  forgotPassword: (email) => post('/auth/forgot-password', { email }),
  resetPassword: (token, email, _rol, newPassword) => post('/auth/reset-password', { token, email, newPassword }),

  // ===== Usuarios y profesores =====
  getUsuarios: (rol) => lista(`/usuarios${qs({ rol })}`),
  createAdministrador: (data) => post('/usuarios/administradores', data),
  getProfesores: () => lista('/profesores'),
  createProfesor: (data) => post('/profesores', data),
  updateProfesor: (id, data) => put(`/profesores/${id}`, data),
  setEspecialidadesProfesor: (id, especialidadIds) => put(`/profesores/${id}/especialidades`, { especialidadIds }),
  deleteProfesor: (id) => del(`/profesores/${id}`),

  // ===== Catálogos =====
  getEspecialidades: () => lista('/especialidades'),
  createEspecialidad: (data) => post('/especialidades', data),
  deleteEspecialidad: (id) => del(`/especialidades/${id}`),

  getCategorias: () => lista('/categorias'),
  createCategoria: (data) => post('/categorias', data),
  updateCategoria: (id, data) => put(`/categorias/${id}`, data),
  deleteCategoria: (id) => del(`/categorias/${id}`),

  getCampos: () => lista('/campos'),
  createCampo: (data) => post('/campos', data),
  updateCampo: (id, data) => put(`/campos/${id}`, data),
  deleteCampo: (id) => del(`/campos/${id}`),

  getTiposPago: () => lista('/tipos-pago'),
  createTipoPago: (data) => post('/tipos-pago', data),
  updateTipoPago: (id, data) => put(`/tipos-pago/${id}`, data),
  deleteTipoPago: (id) => del(`/tipos-pago/${id}`),

  getDesempenos: () => lista('/desempenos'),

  // ===== Cursos =====
  getCursos: () => lista('/cursos'),
  getCursosDisponibles: (edad) => request(`/cursos/disponibles${qs({ edad })}`),
  createCurso: (data) => post('/cursos', data),
  updateCurso: (id, data) => put(`/cursos/${id}`, data),
  deleteCurso: (id) => del(`/cursos/${id}`),

  // ===== Estudiantes y acudientes =====
  getEstudiantes: (params) => lista(`/estudiantes${qs(params)}`),
  getEstudianteById: (id) => request(`/estudiantes/${id}`),
  createEstudiante: (data) => post('/estudiantes', data),
  updateEstudiante: (id, data) => put(`/estudiantes/${id}`, data),
  deleteEstudiante: (id) => del(`/estudiantes/${id}`),

  getMisHijos: () => request('/acudientes/hijos'),
  agregarHijo: (data) => post('/acudientes/hijos', data),
  vincularAcudiente: (acudienteId, estudianteId, principal = false) =>
    post('/acudientes/vincular', { acudiente_id: acudienteId, estudiante_id: estudianteId, principal }),
  desvincularAcudiente: (acudienteId, estudianteId) => del(`/acudientes/${acudienteId}/hijos/${estudianteId}`),

  // ===== Notas, asistencia y observaciones =====
  getNotasByEstudiante: (id) => request(`/notas/estudiante/${id}`),
  getNotasByCurso: (cursoId) => lista(`/notas/curso${qs({ curso_id: cursoId })}`),
  createNota: (data) => post('/notas', data),
  deleteNota: (id) => del(`/notas/${id}`),

  getAsistenciasByCurso: (cursoId, fecha) => lista(`/asistencias${qs({ curso_id: cursoId, fecha })}`),
  getAsistenciasByEstudiante: (id) => request(`/asistencias/estudiante/${id}`),
  registrarAsistencia: (data) => post('/asistencias', data),

  getObservaciones: (estudianteId) => request(`/observaciones/estudiante/${estudianteId}`),
  createObservacion: (data) => post('/observaciones', data),
  deleteObservacion: (id) => del(`/observaciones/${id}`),

  // ===== Pagos =====
  getPagos: (estudianteId) => lista(`/pagos${qs({ estudiante_id: estudianteId })}`),
  getPagosEstudiante: (estudianteId) => request(`/pagos/estudiante/${estudianteId}`),
  createPago: (data) => post('/pagos', data),
  updatePago: (id, data) => put(`/pagos/${id}`, data),
  deletePago: (id) => del(`/pagos/${id}`),
  crearCheckout: (pagoId, monto) => post(`/pagos/${pagoId}/checkout`, monto === undefined ? {} : { monto }),
  registrarPagoManual: (pagoId, data) => post(`/pagos/${pagoId}/manual`, data),
  getTransaccion: (referencia) => request(`/pagos/transaccion/${encodeURIComponent(referencia)}`),
  confirmarPago: (referencia, id) => post('/pagos/confirmar', { referencia, id }),
  simularPago: (referencia, resultado) => post(`/pagos/simulado/${encodeURIComponent(referencia)}`, { resultado }),

  // ===== Noticias (la lectura es pública) =====
  getNoticias: () => lista('/noticias'),
  createNoticia: (data) => post('/noticias', data),
  updateNoticia: (id, data) => put(`/noticias/${id}`, data),
  deleteNoticia: (id) => del(`/noticias/${id}`),

  // ===== Normas y sanciones (las normas se leen sin iniciar sesión) =====
  getNormas: () => request('/normas'),
  getNormasAdmin: () => lista('/normas/todas'),
  createNorma: (data) => post('/normas', data),
  updateNorma: (id, data) => put(`/normas/${id}`, data),
  deleteNorma: (id) => del(`/normas/${id}`),
  getSanciones: (params) => lista(`/sanciones${qs(params)}`),
  getSancionesDeUsuario: (usuarioId) => request(`/sanciones/usuario/${usuarioId}`),
  getSancionesResumen: () => request('/sanciones/resumen'),
  getMisSanciones: () => lista('/sanciones/mias'),
  crearSancion: (data) => post('/sanciones', data),
  revocarSancion: (id, motivo) => put(`/sanciones/${id}/revocar`, { motivo }),
  actualizarSancion: (id, data) => put(`/sanciones/${id}`, data),

  // ===== Horarios =====
  getHorariosByCurso: (cursoId) => lista(`/horarios/curso/${cursoId}`),
  getHorarioEfectivo: (cursoId) => lista(`/horarios/curso/${cursoId}/efectivo`),
  createHorario: (data) => post('/horarios', data),
  updateHorario: (id, data) => put(`/horarios/${id}`, data),
  deleteHorario: (id) => del(`/horarios/${id}`),
  createExcepcionHorario: (data) => post('/horarios/excepciones', data),
  deleteExcepcionHorario: (id) => del(`/horarios/excepciones/${id}`)
};
