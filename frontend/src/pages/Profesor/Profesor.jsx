import { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { api } from '../../services/api';
import ProfileModal from '../../components/common/ProfileModal';
import AsistenciaTab from '../Admin/components/AsistenciaTab';
import NotasTab from '../Admin/components/NotasTab';
import ObservacionesTab from '../Admin/components/ObservacionesTab';

const DIAS_ORDEN = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];

export default function Profesor() {
  const { user, logout, updateProfile } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('inicio');

  const [misCursos, setMisCursos] = useState([]);
  const [misEstudiantes, setMisEstudiantes] = useState([]);
  const [loading, setLoading] = useState(true);

  const [cursoHorarioId, setCursoHorarioId] = useState('');
  const [horario, setHorario] = useState([]);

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
      const [cursos, estudiantes] = await Promise.all([api.getCursos(), api.getEstudiantes()]);
      const propios = cursos.filter((c) => c.profesor_id === user.id);
      setMisCursos(propios);
      setMisEstudiantes(estudiantes.filter((e) => propios.some((c) => c.curso_id === e.curso_id)));
      if (propios.length > 0) setCursoHorarioId(propios[0].curso_id);
      setLoading(false);
    })();
  }, [user?.id]);

  useEffect(() => {
    if (!cursoHorarioId) return;
    (async () => setHorario(await api.getHorarioEfectivo(cursoHorarioId)))();
  }, [cursoHorarioId]);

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
    { id: 'cursos', label: '🏟️ Mis Cursos' },
    { id: 'estudiantes', label: '🎓 Mis Estudiantes' },
    { id: 'asistencia', label: '✅ Asistencia' },
    { id: 'notas', label: '📊 Notas' },
    { id: 'observaciones', label: '📝 Observaciones' },
    { id: 'horario', label: '📅 Horario' }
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
              <h2 className="text-2xl font-bold">¡Bienvenido, {user?.nombre || 'Profesor'}! 👨‍🏫</h2>
              <p className="text-white/70 mt-2">Aquí puedes gestionar tus cursos, la asistencia y las notas.</p>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div className="bg-white rounded-2xl p-5 border border-stone-100 shadow-sm text-center">
                <p className="text-2xl font-extrabold text-neutral-800">{misCursos.length}</p>
                <p className="text-sm text-neutral-500">Cursos asignados</p>
              </div>
              <div className="bg-white rounded-2xl p-5 border border-stone-100 shadow-sm text-center">
                <p className="text-2xl font-extrabold text-neutral-800">{misEstudiantes.length}</p>
                <p className="text-sm text-neutral-500">Estudiantes a cargo</p>
              </div>
              <div className="bg-white rounded-2xl p-5 border border-stone-100 shadow-sm text-center">
                <p className="text-2xl font-extrabold text-neutral-800">{misEstudiantes.filter((e) => e.estado === 'activa').length}</p>
                <p className="text-sm text-neutral-500">Activos</p>
              </div>
            </div>
          </motion.div>
        );

      case 'perfil':
        return (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
            <h2 className="font-semibold text-lg mb-6">👤 Mi Perfil</h2>
            <div className="flex items-center gap-6">
              <div className="w-20 h-20 bg-club-green-50 rounded-2xl flex items-center justify-center text-3xl font-bold text-club-green overflow-hidden">
                {user?.foto ? <img src={user.foto} alt="Perfil" className="w-full h-full object-cover" /> : (user?.nombre?.charAt(0) || 'P')}
              </div>
              <div>
                <h3 className="text-xl font-bold">{user?.nombre}</h3>
                <p className="text-sm text-neutral-500">{user?.email}</p>
                <p className="text-sm text-neutral-500">{user?.telefono || 'Sin teléfono registrado'}</p>
              </div>
            </div>
          </motion.div>
        );

      case 'cursos':
        return (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
            <h2 className="font-semibold text-lg mb-6">🏟️ Mis Cursos</h2>
            {misCursos.length === 0 ? (
              <p className="text-center text-neutral-400 py-8">No tienes cursos asignados todavía</p>
            ) : (
              <div className="grid md:grid-cols-2 gap-4">
                {misCursos.map((c) => (
                  <div key={c.curso_id} className="p-4 bg-stone-50 rounded-xl">
                    <p className="font-semibold">{c.nombre_grupo} — {c.categoria_nombre}</p>
                    <p className="text-sm text-neutral-500">{c.estudiantes_inscritos}/{c.cupo_maximo} estudiantes inscritos</p>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        );

      case 'estudiantes':
        return (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
            <h2 className="font-semibold text-lg mb-6">🎓 Mis Estudiantes</h2>
            {misEstudiantes.length === 0 ? (
              <p className="text-center text-neutral-400 py-8">No tienes estudiantes a cargo todavía</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-neutral-400 border-b border-stone-100">
                    <th className="pb-3 font-medium">Nombre</th>
                    <th className="pb-3 font-medium">Curso</th>
                    <th className="pb-3 font-medium">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {misEstudiantes.map((e) => (
                    <tr key={e.id} className="border-b border-stone-50 last:border-0">
                      <td className="py-3 font-medium text-neutral-700">{e.nombre}</td>
                      <td className="py-3 text-neutral-500">{e.nombre_grupo}</td>
                      <td className="py-3">
                        <span className={`text-xs font-bold px-3 py-1 rounded-full ${e.estado === 'activa' ? 'bg-club-green-50 text-club-green' : 'bg-stone-100 text-stone-400'}`}>{e.estado}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </motion.div>
        );

      case 'asistencia':
        return <AsistenciaTab soloProfesorId={user?.id} />;

      case 'notas':
        return <NotasTab soloProfesorId={user?.id} />;

      case 'observaciones':
        return <ObservacionesTab soloProfesorId={user?.id} />;

      case 'horario':
        return (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-semibold text-lg">📅 Horario</h2>
              <select value={cursoHorarioId} onChange={(e) => setCursoHorarioId(e.target.value)} className="text-sm border border-stone-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-club-green outline-none">
                {misCursos.map((c) => <option key={c.curso_id} value={c.curso_id}>{c.nombre_grupo}</option>)}
              </select>
            </div>
            {misCursos.length === 0 ? (
              <p className="text-center text-neutral-400 py-8">No tienes cursos asignados</p>
            ) : horario.length === 0 ? (
              <p className="text-center text-neutral-400 py-8">Sin horario configurado para este curso</p>
            ) : (
              <div className="space-y-3">
                {[...horario].sort((a, b) => DIAS_ORDEN.indexOf(a.dia_semana) - DIAS_ORDEN.indexOf(b.dia_semana)).map((h, i) => (
                  <div key={i} className="flex items-center justify-between p-4 bg-stone-50 rounded-xl">
                    <div>
                      <p className="font-semibold capitalize">{h.dia_semana}</p>
                      <p className="text-xs text-neutral-500">{h.lugar || 'Lugar por confirmar'}</p>
                    </div>
                    <p className="text-sm text-club-green font-medium">{h.hora_inicio} - {h.hora_fin}</p>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 flex">
      <aside className="w-64 bg-club-dark-2 min-h-screen p-4 fixed left-0 top-0 bottom-0 overflow-y-auto">
        <div className="mb-8">
          <img
            src="/logo-ierd.png"
            alt="IERD Duitama" className="h-14 mx-auto"
          />
        </div>
        <div className="mb-6 p-4 bg-white/5 rounded-xl">
          <p className="text-white font-semibold">{user?.nombre || 'Profesor'}</p>
          <p className="text-xs text-white/40">{misCursos.length} curso(s) asignado(s)</p>
        </div>
        <nav className="space-y-1">
          {menuItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full text-left px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                activeTab === item.id ? 'bg-club-green/20 text-club-green-light' : 'text-white/50 hover:bg-white/5 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <button onClick={handleLogout} className="w-full mt-8 px-4 py-3 rounded-xl text-sm font-medium text-red-400/70 hover:bg-red-500/10 hover:text-red-400 transition-all">
          🚪 Cerrar Sesión
        </button>
      </aside>

      <main className="ml-64 flex-1 p-8">
        <header className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100 mb-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-neutral-800">{menuItems.find((i) => i.id === activeTab)?.label}</h1>
              <p className="text-sm text-neutral-500">Panel del profesor</p>
            </div>
            <button onClick={() => setShowProfile(true)} className="flex items-center gap-3 hover:bg-stone-100 p-2 rounded-xl transition-colors">
              <div className="text-right hidden sm:block">
                <p className="text-sm font-semibold text-neutral-700">{user?.nombre || 'Profesor'}</p>
                <p className="text-[11px] text-neutral-400">Profesor</p>
              </div>
              <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold shadow-sm overflow-hidden" style={{ background: '#1B5E20' }}>
                {user?.foto ? <img src={user.foto} alt="Perfil" className="w-full h-full object-cover" /> : (user?.nombre?.charAt(0) || '👤')}
              </div>
            </button>
          </div>
        </header>

        {renderContent()}
      </main>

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
