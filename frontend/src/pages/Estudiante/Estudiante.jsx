import { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { api } from '../../services/api';
import ProfileModal from '../../components/common/ProfileModal';
import NotaCard from '../../components/common/NotaCard';
import GoalCard from './components/GoalCard';
import StudentStats from './components/StudentStats';
import { formatFecha } from '../../utils/fechas';

const ESTADO_ASISTENCIA_CFG = {
  presente: { label: 'Presente', color: 'bg-club-green-50 text-club-green' },
  no_presente: { label: 'Ausente', color: 'bg-club-red-50 text-club-red' },
  justificado: { label: 'Justificado', color: 'bg-club-amber-50 text-club-amber' }
};

const DIAS_ORDEN = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];

// Metas cosméticas: no existe todavía una tabla de "metas" en la base de
// datos (no hay un RF para esto), así que se dejan como contenido de
// ejemplo mientras no se defina ese módulo.
const goals = [
  { id: 1, title: 'Mejorar técnica de pase', description: 'Precisión en pases cortos', progress: 75, deadline: '15 Feb 2025' },
  { id: 2, title: 'Asistencia perfecta', description: 'No faltar a ningún entrenamiento', progress: 60, deadline: '28 Feb 2025' },
  { id: 3, title: 'Subir promedio', description: 'Alcanzar 8.0 de promedio general', progress: 45, deadline: '15 Mar 2025' }
];

export default function Estudiante() {
  const { user, logout, updateProfile } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('inicio');

  // ===== MIS PROPIOS DATOS (RF-017: consulta de mi propio registro) =====
  // estudiante.id === usuario.id (herencia 1:1), así que el propio user.id
  // es el id que se le pasa a los endpoints protegidos por ownerOrStaff.
  const [miInfo, setMiInfo] = useState(null);
  const [notas, setNotas] = useState([]);
  const [asistencias, setAsistencias] = useState([]);
  const [horario, setHorario] = useState([]);
  const [bloqueo, setBloqueo] = useState('');
  const [loading, setLoading] = useState(true);

  const [showProfile, setShowProfile] = useState(false);
  const [userData, setUserData] = useState({
    nombre: user?.nombre || '',
    apodo: user?.apodo || '',
    email: user?.email || '',
    telefono: user?.telefono || '',
    cumpleanos: user?.cumpleanos || '',
    foto: user?.foto || '',
    rol: user?.rol || ''
  });

  useEffect(() => {
    if (!user?.id) return;
    (async () => {
      setLoading(true);
      try {
        const [info, misNotas, misAsistencias] = await Promise.all([
          api.getEstudianteById(user.id),
          api.getNotasByEstudiante(user.id),
          api.getAsistenciasByEstudiante(user.id)
        ]);
        setMiInfo(info);
        setNotas(misNotas || []);
        setAsistencias(misAsistencias || []);

        if (info?.curso_id) {
          const horarioEfectivo = await api.getHorarioEfectivo(info.curso_id);
          setHorario(horarioEfectivo || []);
        }
      } catch (error) {
        // Acceso retirado a mitad de sesión (pago vencido, retiro...): se muestra el motivo.
        setBloqueo(error.message || 'No se pudo cargar tu información');
      } finally {
        setLoading(false);
      }
    })();
  }, [user?.id]);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  // Si falla, se lanza el error: ProfileModal lo muestra dentro del modal con el motivo real.
  const handleProfileSave = async (data) => {
    const result = await updateProfile(data);
    if (!result.success) throw new Error(result.error || 'Error al actualizar el perfil');
    setUserData({
        nombre: result.user.nombre || '',
        apodo: result.user.apodo || '',
        email: result.user.email || '',
        telefono: result.user.telefono || '',
        cumpleanos: result.user.cumpleanos || '',
        foto: result.user.foto || '',
        rol: result.user.rol || ''
    });

  };

  const menuItems = [
    { id: 'inicio', label: '🏠 Inicio' },
    { id: 'perfil', label: '👤 Mi Perfil' },
    { id: 'horario', label: '📅 Mi Horario' },
    { id: 'notas', label: '📊 Mis Notas' },
    { id: 'asistencia', label: '✅ Mi Asistencia' }
  ];

  const porcentajeAsistencia = asistencias.length > 0
    ? Math.round((asistencias.filter(a => a.estado === 'presente').length / asistencias.length) * 100)
    : 0;

  const promedioGeneral = notas.length > 0
    ? notas.reduce((sum, n) => {
        const det = n.detalle || [];
        const prom = det.length > 0 ? det.reduce((s, d) => s + Number(d.calificacion), 0) / det.length : 0;
        return sum + prom;
      }, 0) / notas.length
    : 0;

  const mejorNota = notas.length > 0
    ? Math.max(...notas.map(n => {
        const det = n.detalle || [];
        return det.length > 0 ? det.reduce((s, d) => s + Number(d.calificacion), 0) / det.length : 0;
      }))
    : 0;

  const studentStats = [
    { icon: 'lucide:star', value: promedioGeneral.toFixed(1), label: 'Promedio' },
    { icon: 'lucide:calendar', value: horario.length, label: 'Sesiones/Semana' },
    { icon: 'lucide:clipboard-check', value: `${porcentajeAsistencia}%`, label: 'Asistencia' },
    { icon: 'lucide:trophy', value: mejorNota.toFixed(1), label: 'Mejor Nota' }
  ];

  const renderContent = () => {
    if (loading) {
      return <div className="text-center py-16 text-neutral-400">Cargando información...</div>;
    }

    switch (activeTab) {
      case 'inicio':
        return (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }}>
            <div className="bg-gradient-to-r from-club-green/90 to-club-dark-2 rounded-2xl p-8 text-white mb-6">
              <h2 className="text-2xl font-bold">¡Bienvenido, {user?.nombre || 'Estudiante'}! ⚽</h2>
              <p className="text-white/70 mt-2">Sigue entrenando con pasión y disciplina. ¡Tú puedes!</p>
            </div>

            <StudentStats stats={studentStats} />

            <div className="grid lg:grid-cols-2 gap-6 mt-6">
              <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
                <h3 className="font-semibold text-lg mb-4 flex items-center gap-2">
                  <span>🎯</span> Mis Metas
                </h3>
                <div className="space-y-4">
                  {goals.map((goal) => (
                    <GoalCard key={goal.id} goal={goal} />
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
                <h3 className="font-semibold text-lg mb-4 flex items-center gap-2">
                  <span>📈</span> Progreso
                </h3>
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-neutral-600">Asistencia</span>
                      <span className="font-bold text-club-green">{porcentajeAsistencia}%</span>
                    </div>
                    <div className="w-full h-2 bg-stone-100 rounded-full mt-1 overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${porcentajeAsistencia}%` }}
                        transition={{ duration: 1 }}
                        className="h-full bg-club-green rounded-full"
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-neutral-600">Promedio General</span>
                      <span className="font-bold text-club-orange">{promedioGeneral.toFixed(1)}/10</span>
                    </div>
                    <div className="w-full h-2 bg-stone-100 rounded-full mt-1 overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${(promedioGeneral / 10) * 100}%` }}
                        transition={{ duration: 1 }}
                        className="h-full bg-club-orange rounded-full"
                      />
                    </div>
                  </div>
                </div>
                <div className="mt-4 p-3 bg-club-green-50 rounded-xl">
                  <p className="text-xs text-club-green font-medium">💡 Consejo: La práctica constante es la clave del éxito. ¡Sigue así!</p>
                </div>
              </div>
            </div>
          </motion.div>
        );

      case 'perfil':
        return (
          <motion.div
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
            className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100"
          >
            <h2 className="font-semibold text-lg mb-6">👤 Mi Perfil</h2>
            <div className="flex items-center gap-6 mb-6">
              <div className="w-20 h-20 bg-club-green-50 rounded-2xl flex items-center justify-center text-3xl font-bold text-club-green overflow-hidden">
                {miInfo?.foto ? <img src={miInfo.foto} alt="Perfil" className="w-full h-full object-cover" /> : (user?.nombre?.charAt(0) || 'E')}
              </div>
              <div>
                <h3 className="text-xl font-bold">{user?.nombre || 'Estudiante'}</h3>
                <p className="text-sm text-neutral-500">{miInfo?.categoria_nombre ? `${miInfo.categoria_nombre} · ${miInfo.nombre_grupo}` : 'Sin curso asignado'}</p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-stone-50 rounded-xl">
                <p className="text-xs text-neutral-400">Documento</p>
                <p className="font-semibold">{miInfo?.documento || '-'}</p>
              </div>
              <div className="p-4 bg-stone-50 rounded-xl">
                <p className="text-xs text-neutral-400">Categoría</p>
                <p className="font-semibold">{miInfo?.categoria_nombre || '-'}</p>
              </div>
              <div className="p-4 bg-stone-50 rounded-xl">
                <p className="text-xs text-neutral-400">Grupo</p>
                <p className="font-semibold">{miInfo?.nombre_grupo || 'Sin asignar'}</p>
              </div>
              <div className="p-4 bg-stone-50 rounded-xl">
                <p className="text-xs text-neutral-400">Estado</p>
                <p className="font-semibold capitalize">{miInfo?.estado || 'Activo'}</p>
              </div>
            </div>
          </motion.div>
        );

      case 'horario':
        return (
          <motion.div
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
            className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100"
          >
            <h2 className="font-semibold text-lg mb-6">📅 Mi Horario</h2>
            {!miInfo?.curso_id ? (
              <p className="text-center text-neutral-400 py-8">Todavía no tienes un curso asignado</p>
            ) : horario.length === 0 ? (
              <p className="text-center text-neutral-400 py-8">Sin horario configurado para tu curso</p>
            ) : (
              <div className="space-y-3">
                {[...horario]
                  .sort((a, b) => DIAS_ORDEN.indexOf(a.dia_semana) - DIAS_ORDEN.indexOf(b.dia_semana))
                  .map((h, i) => (
                    <motion.div
                      key={h.horario_id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 * i }}
                      className="flex items-center justify-between p-4 bg-stone-50 rounded-xl hover:bg-stone-100 transition-colors"
                    >
                      <div>
                        <p className="font-semibold capitalize">{h.dia_semana}</p>
                        <p className="text-sm text-neutral-500">{h.lugar || 'Lugar por confirmar'}</p>
                        {h.estado_sesion === 'cancelado' && <p className="text-xs text-club-red font-semibold">Cancelado {formatFecha(h.fecha_original)}{h.motivo ? ` · ${h.motivo}` : ''}</p>}
                        {h.estado_sesion === 'reprogramado' && <p className="text-xs text-club-amber font-semibold">Reprogramado para {formatFecha(h.fecha_nueva)}</p>}
                      </div>
                      <p className="text-sm text-club-green font-medium">{h.hora_inicio} - {h.hora_fin}</p>
                    </motion.div>
                  ))}
              </div>
            )}
          </motion.div>
        );

      case 'notas':
        return (
          <motion.div
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
            className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100"
          >
            <h2 className="font-semibold text-lg mb-6">📊 Mis Notas</h2>
            {notas.length === 0 ? (
              <p className="text-center text-neutral-400 py-8">No hay notas registradas</p>
            ) : (
              <div className="space-y-3">
                {notas.map((nota, index) => (
                  <NotaCard key={nota.nota_id} nota={nota} index={index} />
                ))}
              </div>
            )}
          </motion.div>
        );

      case 'asistencia':
        return (
          <motion.div
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
            className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100"
          >
            <h2 className="font-semibold text-lg mb-6">✅ Mi Asistencia</h2>
            {asistencias.length === 0 ? (
              <p className="text-center text-neutral-400 py-8">No hay registros de asistencia</p>
            ) : (
              <div className="space-y-3">
                {asistencias.map((item, index) => (
                  <motion.div
                    key={`${item.asistencia_id}-${item.estudiante_id}`} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 * index }}
                    className="flex items-center justify-between p-4 bg-stone-50 rounded-xl hover:bg-stone-100 transition-colors"
                  >
                    <p className="font-semibold">{formatFecha(item.fecha)}</p>
                    <span className={`text-xs font-bold px-3 py-1 rounded-full ${ESTADO_ASISTENCIA_CFG[item.estado]?.color || 'bg-stone-50 text-stone-400'}`}>
                      {ESTADO_ASISTENCIA_CFG[item.estado]?.label || item.estado}
                    </span>
                  </motion.div>
                ))}
              </div>
            )}
          </motion.div>
        );

      default:
        return null;
    }
  };

  if (bloqueo) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl p-8 shadow-sm border border-stone-100 max-w-md text-center">
          <p className="text-5xl mb-3">🔒</p>
          <h2 className="font-semibold text-lg text-neutral-800">Tu acceso está en pausa</h2>
          <p className="text-sm text-neutral-600 mt-2">{bloqueo}</p>
          <p className="text-xs text-neutral-400 mt-3">Pídele a tu acudiente que revise los pagos desde su cuenta.</p>
          <button onClick={handleLogout} className="mt-6 bg-club-green hover:bg-club-green-light text-white font-semibold px-6 py-2.5 rounded-xl transition-colors">Salir</button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 flex">
      {/* Sidebar */}
      <aside className="w-64 bg-club-dark-2 min-h-screen p-4 fixed left-0 top-0 bottom-0 overflow-y-auto">
        <div className="mb-8">
          <img
            src="/logo-ierd.png"
            alt="IERD Duitama"
            className="h-14 mx-auto"
          />
        </div>

        <div className="mb-6 p-4 bg-white/5 rounded-xl">
          <p className="text-white font-semibold">{user?.nombre || 'Usuario'}</p>
          <p className="text-xs text-white/40">{miInfo?.nombre_grupo || 'Sin categoría'}</p>
        </div>

        <nav className="space-y-1">
          {menuItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full text-left px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                activeTab === item.id
                  ? 'bg-club-green/20 text-club-green-light'
                  : 'text-white/50 hover:bg-white/5 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <button
          onClick={handleLogout}
          className="w-full mt-8 px-4 py-3 rounded-xl text-sm font-medium text-red-400/70 hover:bg-red-500/10 hover:text-red-400 transition-all"
        >
          🚪 Cerrar Sesión
        </button>
      </aside>

      {/* Main Content */}
      <main className="ml-64 flex-1 p-8">
        <header className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100 mb-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-neutral-800">
                {menuItems.find(item => item.id === activeTab)?.label || 'Inicio'}
              </h1>
              <p className="text-sm text-neutral-500">Bienvenido a tu panel estudiantil</p>
            </div>
            <button
              onClick={() => setShowProfile(true)}
              className="flex items-center gap-3 hover:bg-stone-100 p-2 rounded-xl transition-colors"
            >
              <div className="text-right hidden sm:block">
                <p className="text-sm font-semibold text-neutral-700">{user?.nombre || 'Estudiante'}</p>
                <p className="text-[11px] text-neutral-400">Estudiante</p>
              </div>
              <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold shadow-sm overflow-hidden" style={{ background: '#1B5E20' }}>
                {user?.foto ? (
                  <img src={user.foto} alt="Perfil" className="w-full h-full object-cover" />
                ) : (
                  user?.nombre?.charAt(0) || '👤'
                )}
              </div>
            </button>
          </div>
        </header>

        {renderContent()}
      </main>

      {/* Modal de Perfil */}
      <ProfileModal
        isOpen={showProfile}
        onClose={() => setShowProfile(false)}
        userData={userData}
        onSave={handleProfileSave}
        onLogout={handleLogout}
        blockedFields={['nombre', 'email', 'cumpleanos', 'rol']}
      />
    </div>
  );
}
