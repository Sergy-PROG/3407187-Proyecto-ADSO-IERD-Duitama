const express = require('express');
const {
  authMiddleware: A, optionalAuth, adminOnly, profesorOnly: staff, acudienteOnly,
  propietarioOStaff, accesoEstudiante
} = require('../middleware/auth.cjs');

const auth = require('../controllers/authController.cjs');
const usuarios = require('../controllers/usuarioController.cjs');
const profesores = require('../controllers/profesorController.cjs');
const cat = require('../controllers/catalogosController.cjs');
const cursos = require('../controllers/cursoController.cjs');
const estudiantes = require('../controllers/estudianteController.cjs');
const acudientes = require('../controllers/acudienteController.cjs');
const notas = require('../controllers/notaController.cjs');
const asistencias = require('../controllers/asistenciaController.cjs');
const pagos = require('../controllers/pagoController.cjs');
const noticias = require('../controllers/noticiaController.cjs');
const horarios = require('../controllers/horarioController.cjs');
const observaciones = require('../controllers/observacionController.cjs');
const sanciones = require('../controllers/sancionController.cjs');

const { limitarLogin, limitarOlvidoClave, limitarRestablecer } = require('../middleware/limitador.cjs');

const r = express.Router();

// ---- Autenticación ----
r.post('/auth/login', limitarLogin, auth.login);
r.post('/auth/register', auth.register);
r.get('/auth/profile', A, auth.getProfile);
r.put('/auth/profile', A, auth.updateProfile);
r.get('/auth/profile/fotos', A, auth.getHistorialFoto);
r.post('/auth/forgot-password', limitarOlvidoClave, auth.forgotPassword);
r.post('/auth/reset-password', limitarRestablecer, auth.resetPassword);

// ---- Usuarios y profesores ----
r.get('/usuarios', A, adminOnly, usuarios.getUsuarios);
r.get('/usuarios/:id', A, adminOnly, usuarios.getUsuarioById);
r.post('/usuarios/administradores', A, adminOnly, usuarios.createAdministrador);

r.get('/profesores', A, profesores.getProfesores);
r.get('/profesores/:id', A, profesores.getProfesorById);
r.post('/profesores', A, adminOnly, profesores.createProfesor);
r.put('/profesores/:id', A, adminOnly, profesores.updateProfesor);
r.put('/profesores/:id/especialidades', A, adminOnly, profesores.setEspecialidadesProfesor);
r.delete('/profesores/:id', A, adminOnly, profesores.deleteProfesor);

// ---- Catálogos (lectura para cualquier sesión; escritura solo admin) ----
for (const [ruta, crud] of [['especialidades', cat.especialidades], ['categorias', cat.categorias], ['campos', cat.campos], ['tipos-pago', cat.tiposPago]]) {
  r.get(`/${ruta}`, A, crud.listar);
  r.post(`/${ruta}`, A, adminOnly, crud.crear);
  r.put(`/${ruta}/:id`, A, adminOnly, crud.actualizar);
  r.delete(`/${ruta}/:id`, A, adminOnly, crud.eliminar);
}
r.get('/desempenos', A, cat.listarDesempenos);

// ---- Cursos ----
r.get('/cursos', A, cursos.getCursos);
r.get('/cursos/disponibles', A, cursos.getCursosDisponibles);
r.get('/cursos/:id', A, cursos.getCursoById);
r.post('/cursos', A, adminOnly, cursos.createCurso);
r.put('/cursos/:id', A, adminOnly, cursos.updateCurso);
r.delete('/cursos/:id', A, adminOnly, cursos.deleteCurso);

// ---- Estudiantes ----
r.get('/estudiantes', A, staff, estudiantes.getEstudiantes);
r.get('/estudiantes/:id', A, accesoEstudiante, estudiantes.getEstudianteById);
r.post('/estudiantes', A, adminOnly, estudiantes.createEstudiante);
r.put('/estudiantes/:id', A, adminOnly, estudiantes.updateEstudiante);
r.delete('/estudiantes/:id', A, adminOnly, estudiantes.deleteEstudiante);

// ---- Acudientes ----
r.get('/acudientes/hijos', A, acudienteOnly, acudientes.getHijos);
r.post('/acudientes/hijos', A, acudienteOnly, acudientes.agregarHijo);
r.get('/acudientes/:acudienteId/hijos', A, staff, acudientes.getHijos);
r.post('/acudientes/vincular', A, adminOnly, acudientes.linkAcudiente);
r.delete('/acudientes/:acudienteId/hijos/:estudianteId', A, adminOnly, acudientes.unlinkAcudiente);

// ---- Notas, asistencia y observaciones ----
r.get('/notas/estudiante/:estudianteId', A, accesoEstudiante, notas.getNotasByEstudiante);
r.get('/notas/curso', A, staff, notas.getNotasByCurso);
r.post('/notas', A, staff, notas.createNota);
r.delete('/notas/:id', A, staff, notas.deleteNota);

r.get('/asistencias', A, staff, asistencias.getAsistencias);
r.get('/asistencias/estudiante/:estudianteId', A, accesoEstudiante, asistencias.getAsistenciasByEstudiante);
r.post('/asistencias', A, staff, asistencias.registrarAsistencia);

r.get('/observaciones/estudiante/:estudianteId', A, accesoEstudiante, observaciones.getObservaciones);
r.post('/observaciones', A, staff, observaciones.createObservacion);
r.delete('/observaciones/:id', A, staff, observaciones.deleteObservacion);

// ---- Pagos ----
r.post('/pagos/webhook/wompi', pagos.webhookWompi);                 // público: se valida con checksum
r.get('/pagos', A, adminOnly, pagos.getPagos);
r.get('/pagos/estudiante/:id', A, propietarioOStaff, pagos.getPagosEstudiante);
r.post('/pagos', A, adminOnly, pagos.createPago);
r.put('/pagos/:id', A, adminOnly, pagos.updatePago);
r.delete('/pagos/:id', A, adminOnly, pagos.deletePago);
r.post('/pagos/confirmar', A, pagos.confirmarPago);
r.get('/pagos/transaccion/:referencia', A, pagos.getTransaccion);
r.post('/pagos/simulado/:referencia', A, pagos.simularResultado);
r.post('/pagos/:id/checkout', A, pagos.crearCheckout);
r.post('/pagos/:id/manual', A, adminOnly, pagos.pagoManual);

// ---- Noticias (lectura pública; escritura admin) ----
r.get('/noticias', optionalAuth, noticias.getNoticias);
r.post('/noticias', A, adminOnly, noticias.createNoticia);
r.put('/noticias/:id', A, adminOnly, noticias.updateNoticia);
r.delete('/noticias/:id', A, adminOnly, noticias.deleteNoticia);

// ---- Horarios ----
r.get('/horarios/curso/:cursoId', A, horarios.getHorariosByCurso);
r.get('/horarios/curso/:cursoId/efectivo', A, horarios.getHorarioEfectivo);
r.post('/horarios', A, adminOnly, horarios.createHorario);
r.put('/horarios/:id', A, adminOnly, horarios.updateHorario);
r.delete('/horarios/:id', A, adminOnly, horarios.deleteHorario);
r.post('/horarios/excepciones', A, adminOnly, horarios.createExcepcion);
r.delete('/horarios/excepciones/:id', A, adminOnly, horarios.deleteExcepcion);

// ---- Normas (lectura pública) y sanciones (exclusivo del administrador) ----
r.get('/normas', sanciones.listarNormas);
r.get('/normas/todas', A, adminOnly, sanciones.listarNormasAdmin);
r.post('/normas', A, adminOnly, sanciones.crearNorma);
r.put('/normas/:id', A, adminOnly, sanciones.actualizarNorma);
r.delete('/normas/:id', A, adminOnly, sanciones.eliminarNorma);

r.get('/sanciones/mias', A, sanciones.mias);
r.get('/sanciones/resumen', A, adminOnly, sanciones.resumen);
r.get('/sanciones', A, adminOnly, sanciones.listar);
r.get('/sanciones/usuario/:id', A, adminOnly, sanciones.deUsuario);
r.post('/sanciones', A, adminOnly, sanciones.crear);
r.put('/sanciones/:id/revocar', A, adminOnly, sanciones.revocar);
r.put('/sanciones/:id', A, adminOnly, sanciones.actualizar);

module.exports = r;
