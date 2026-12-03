import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import ProfileModal from '../../components/common/ProfileModal';
import ResumenTab from './components/ResumenTab';
import EstudiantesTab from './components/EstudiantesTab';
import ProfesoresTab from './components/ProfesoresTab';
import CategoriasTab from './components/CategoriasTab';
import CursosTab from './components/CursosTab';
import EspecialidadesTab from './components/EspecialidadesTab';
import PagosTab from './components/PagosTab';
import TiposPagoTab from './components/TiposPagoTab';
import AsistenciaTab from './components/AsistenciaTab';
import NotasTab from './components/NotasTab';
import HorariosTab from './components/HorariosTab';
import CamposTab from './components/CamposTab';
import SancionesTab from './components/SancionesTab';
import ObservacionesTab from './components/ObservacionesTab';
import NoticiasTab from './components/NoticiasTab';
import UsuariosTab from './components/UsuariosTab';

const MENU = [
  { id: 'resumen', label: '🏠 Resumen', Component: ResumenTab },
  { id: 'estudiantes', label: '🎓 Estudiantes', Component: EstudiantesTab },
  { id: 'profesores', label: '👨‍🏫 Profesores', Component: ProfesoresTab },
  { id: 'categorias', label: '🏷️ Categorías', Component: CategoriasTab },
  { id: 'cursos', label: '🏟️ Cursos', Component: CursosTab },
  { id: 'especialidades', label: '⚽ Especialidades', Component: EspecialidadesTab },
  { id: 'pagos', label: '💳 Pagos', Component: PagosTab },
  { id: 'tiposPago', label: '💰 Tipos de Pago', Component: TiposPagoTab },
  { id: 'asistencia', label: '✅ Asistencia', Component: AsistenciaTab },
  { id: 'notas', label: '📊 Notas', Component: NotasTab },
  { id: 'observaciones', label: '📝 Observaciones', Component: ObservacionesTab },
  { id: 'campos', label: '🏟️ Canchas', Component: CamposTab },
  { id: 'sanciones', label: '🛡️ Sanciones', Component: SancionesTab },
  { id: 'horarios', label: '📅 Horarios', Component: HorariosTab },
  { id: 'noticias', label: '📰 Noticias', Component: NoticiasTab },
  { id: 'usuarios', label: '👥 Usuarios', Component: UsuariosTab }
];

export default function Admin() {
  const { user, logout, updateProfile } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('resumen');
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

  const ActiveComponent = MENU.find((m) => m.id === activeTab)?.Component || ResumenTab;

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
          <p className="text-white font-semibold">{user?.nombre || 'Administrador'}</p>
          <p className="text-xs text-white/40">Administrador</p>
        </div>

        <nav className="space-y-1">
          {MENU.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full text-left px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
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
          className="w-full mt-6 px-4 py-3 rounded-xl text-sm font-medium text-red-400/70 hover:bg-red-500/10 hover:text-red-400 transition-all"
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
                {MENU.find((m) => m.id === activeTab)?.label}
              </h1>
              <p className="text-sm text-neutral-500">Panel de administración</p>
            </div>
            <button
              onClick={() => setShowProfile(true)}
              className="flex items-center gap-3 hover:bg-stone-100 p-2 rounded-xl transition-colors"
            >
              <div className="text-right hidden sm:block">
                <p className="text-sm font-semibold text-neutral-700">{user?.nombre || 'Administrador'}</p>
                <p className="text-[11px] text-neutral-400">Administrador</p>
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

        <ActiveComponent />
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
