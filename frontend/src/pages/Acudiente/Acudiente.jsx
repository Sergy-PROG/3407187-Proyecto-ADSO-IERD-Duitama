import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { api } from '../../services/api';
import ProfileModal from '../../components/common/ProfileModal';
import NotaCard from '../../components/common/NotaCard';
import HijoSelector from './components/HijoSelector';
import AgregarHijoModal from './components/AgregarHijoModal';
import PagosHijo from './components/PagosHijo';
import AccesoBloqueado from './components/AccesoBloqueado';
import { formatCOP, formatFecha } from '../../utils/fechas';

const ESTADO_ASISTENCIA_CFG = {
  presente: { label: 'Presente', color: 'bg-club-green-50 text-club-green' },
  no_presente: { label: 'Ausente', color: 'bg-club-red-50 text-club-red' },
  justificado: { label: 'Justificado', color: 'bg-club-amber-50 text-club-amber' }
};
const GRAVEDAD_CFG = {
  leve: 'bg-club-amber-50 text-club-amber',
  moderada: 'bg-orange-50 text-orange-600',
  grave: 'bg-club-red-50 text-club-red'
};
const TABS_PROTEGIDAS = ['notas', 'asistencia', 'horario', 'observaciones'];
const UI_KEY = 'ierd_acudiente_ui';

const leerUI = () => {
  try { return JSON.parse(sessionStorage.getItem(UI_KEY)) || {}; } catch { return {}; }
};

const tarjeta = 'bg-white rounded-2xl p-6 shadow-sm border border-stone-100';

export default function Acudiente() {
  const { user, logout, updateProfile } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState(() => leerUI().tab || 'inicio');
  const [hijos, setHijos] = useState([]);
  const [hijoActivoId, setHijoActivoId] = useState(() => leerUI().hijo || null);
  const [loadingHijos, setLoadingHijos] = useState(true);
  const [errorHijos, setErrorHijos] = useState('');
  const [showAgregar, setShowAgregar] = useState(false);

  // Pagos del hijo activo (siempre disponibles: así se puede pagar sin acceso)
  const [pagos, setPagos] = useState([]);
  const [loadingPagos, setLoadingPagos] = useState(false);
  const [errorPagos, setErrorPagos] = useState('');

  // Información del hijo activo (solo si su acceso está habilitado)
  const [datos, setDatos] = useState({ notas: [], asistencias: [], horario: [], observaciones: [] });
  const [loadingDatos, setLoadingDatos] = useState(false);

  const [showProfile, setShowProfile] = useState(false);

  const hijoActivo = hijos.find((h) => h.estudiante_id === hijoActivoId) || null;
  const accesoActivo = Boolean(hijoActivo?.acceso?.activo);

  useEffect(() => {
    sessionStorage.setItem(UI_KEY, JSON.stringify({ tab: activeTab, hijo: hijoActivoId }));
  }, [activeTab, hijoActivoId]);

  const cargarHijos = useCallback(async (seleccionarId) => {
    try {
      const lista = await api.getMisHijos();
      setHijos(lista);
      setErrorHijos('');
      setHijoActivoId((actual) => {
        if (seleccionarId) return seleccionarId;
        return lista.some((h) => h.estudiante_id === actual) ? actual : (lista[0]?.estudiante_id ?? null);
      });
    } catch (error) {
      setErrorHijos(error.message);
    } finally {
      setLoadingHijos(false);
    }
  }, []);

  useEffect(() => { cargarHijos(); }, [cargarHijos]);

  // Al cambiar de hijo: sus pagos y, si tiene acceso, su información.
  useEffect(() => {
    if (!hijoActivo) return;
    let vigente = true;
    const id = hijoActivo.estudiante_id;

    setLoadingPagos(true);
    api.getPagosEstudiante(id)
      .then((p) => { if (vigente) { setPagos(p); setErrorPagos(''); } })
      .catch((e) => { if (vigente) setErrorPagos(e.message); })
      .finally(() => { if (vigente) setLoadingPagos(false); });

    if (hijoActivo.acceso?.activo) {
      setLoadingDatos(true);
      Promise.all([
        api.getNotasByEstudiante(id),
        api.getAsistenciasByEstudiante(id),
        hijoActivo.curso_id ? api.getHorarioEfectivo(hijoActivo.curso_id) : Promise.resolve([]),
        api.getObservaciones(id)
      ])
        .then(([notas, asistencias, horario, observaciones]) => { if (vigente) setDatos({ notas, asistencias, horario, observaciones }); })
        .catch(() => { if (vigente) setDatos({ notas: [], asistencias: [], horario: [], observaciones: [] }); })
        .finally(() => { if (vigente) setLoadingDatos(false); });
    } else {
      setDatos({ notas: [], asistencias: [], horario: [], observaciones: [] });
    }
    return () => { vigente = false; };
  }, [hijoActivo?.estudiante_id, hijoActivo?.acceso?.activo, hijoActivo?.curso_id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleLogout = () => {
    sessionStorage.removeItem(UI_KEY);
    logout();
    navigate('/');
  };

  // Si falla, se lanza el error: ProfileModal lo muestra dentro del modal con el motivo real.
  const handleProfileSave = async (data) => {
    const result = await updateProfile(data);
    if (!result.success) throw new Error(result.error || 'Error al actualizar el perfil');
  };

  const handleHijoCreado = async (hijo) => {
    setShowAgregar(false);
    await cargarHijos(hijo.estudiante_id);
    setActiveTab('pagos');
  };

  const pendientes = hijos.filter((h) => !h.acceso?.activo).length;

  const menuItems = [
    { id: 'inicio', label: '🏠 Inicio' },
    { id: 'pagos', label: '💳 Pagos', badge: pendientes },
    { id: 'notas', label: '📊 Notas' },
    { id: 'asistencia', label: '✅ Asistencia' },
    { id: 'horario', label: '📅 Horario' },
    { id: 'observaciones', label: '📝 Observaciones' }
  ];

  const { notas, asistencias, horario, observaciones } = datos;
  const promedioGeneral = notas.length > 0
    ? notas.reduce((sum, n) => sum + (n.detalle.length ? n.detalle.reduce((s, d) => s + Number(d.calificacion), 0) / n.detalle.length : 0), 0) / notas.length
    : 0;
  const porcentajeAsistencia = asistencias.length > 0
    ? Math.round((asistencias.filter((a) => a.estado === 'presente').length / asistencias.length) * 100)
    : 0;

  const contenedor = (titulo, children) => (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className={tarjeta}>
      <h2 className="font-semibold text-lg mb-6">{titulo}</h2>
      {children}
    </motion.div>
  );

  const renderInicio = () => (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}>
      <div className="bg-gradient-to-r from-club-green/90 to-club-dark-2 rounded-2xl p-8 text-white mb-6">
        <h2 className="text-2xl font-bold">¡Bienvenido/a, {user?.nombre || 'Acudiente'}! 👨‍👦</h2>
        <p className="text-white/70 mt-2">Aquí puedes inscribir a tus hijos, pagar y seguir su progreso en la escuela.</p>
      </div>

      {hijoActivo && (
        <div className={`rounded-2xl p-5 mb-6 border ${accesoActivo ? 'bg-club-green-50 border-club-green/30' : 'bg-club-amber-50 border-club-amber/40'}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-neutral-800">
                {accesoActivo ? '✅' : '⏳'} {hijoActivo.estudiante_nombre}
                <span className="font-normal text-neutral-500"> · {hijoActivo.categoria} · Grupo {hijoActivo.grupo}</span>
              </p>
              <p className="text-sm text-neutral-600 mt-1">{hijoActivo.acceso.mensaje}</p>
            </div>
            {!accesoActivo && hijoActivo.acceso.situacion !== 'RETIRADA' && hijoActivo.acceso.situacion !== 'FINALIZADA' && (
              <button onClick={() => setActiveTab('pagos')} className="bg-club-green hover:bg-club-green-light text-white font-semibold px-5 py-2 rounded-xl transition-colors">
                💳 Pagar {formatCOP(hijoActivo.resumen_pagos.falta)}
              </button>
            )}
          </div>
        </div>
      )}

      {accesoActivo && (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-6">
          <div className="bg-white rounded-2xl p-5 border border-stone-100 shadow-sm text-center">
            <p className="text-2xl font-extrabold text-neutral-800">{promedioGeneral.toFixed(1)}</p>
            <p className="text-sm text-neutral-500">Promedio general</p>
          </div>
          <div className="bg-white rounded-2xl p-5 border border-stone-100 shadow-sm text-center">
            <p className="text-2xl font-extrabold text-neutral-800">{porcentajeAsistencia}%</p>
            <p className="text-sm text-neutral-500">Asistencia</p>
          </div>
          <div className="bg-white rounded-2xl p-5 border border-stone-100 shadow-sm text-center">
            <p className="text-2xl font-extrabold text-neutral-800">{horario.length}</p>
            <p className="text-sm text-neutral-500">Sesiones/semana</p>
          </div>
        </div>
      )}

      {hijos.length > 1 && (
        <div className={tarjeta}>
          <h3 className="font-semibold mb-3">Estado de tus hijos</h3>
          <div className="space-y-2">
            {hijos.map((h) => (
              <button key={h.estudiante_id} onClick={() => setHijoActivoId(h.estudiante_id)}
                className="w-full flex items-center justify-between p-3 bg-stone-50 hover:bg-stone-100 rounded-xl text-left transition-colors">
                <span className="font-medium text-neutral-700">{h.estudiante_nombre}</span>
                <span className={`text-xs font-bold px-3 py-1 rounded-full ${h.acceso.activo ? 'bg-club-green-50 text-club-green' : 'bg-club-amber-50 text-club-amber'}`}>
                  {h.acceso.activo ? 'Al día' : `Falta ${formatCOP(h.resumen_pagos.falta)}`}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );

  const renderContent = () => {
    if (loadingHijos) return <div className="text-center py-16 text-neutral-400">Cargando información...</div>;
    if (errorHijos) return <div className={`${tarjeta} text-center text-club-red`}>{errorHijos}</div>;

    if (hijos.length === 0) {
      return (
        <div className={`${tarjeta} p-10 text-center`}>
          <p className="text-5xl mb-3">👨‍👧</p>
          <h3 className="font-semibold text-lg text-neutral-700">Aún no has registrado a ningún hijo</h3>
          <p className="text-sm text-neutral-500 mt-1 mb-6">Registra a tu hijo/a para inscribirlo y pagar su inscripción y matrícula.</p>
          <button onClick={() => setShowAgregar(true)} className="bg-club-green hover:bg-club-green-light text-white font-semibold px-6 py-3 rounded-xl transition-colors">
            ➕ Registrar mi primer hijo
          </button>
        </div>
      );
    }

    if (activeTab === 'inicio') return renderInicio();
    if (activeTab === 'pagos') return <PagosHijo hijo={hijoActivo} pagos={pagos} loading={loadingPagos} error={errorPagos} />;

    if (TABS_PROTEGIDAS.includes(activeTab) && !accesoActivo) {
      return <AccesoBloqueado hijo={hijoActivo} onIrAPagos={() => setActiveTab('pagos')} />;
    }
    if (loadingDatos) return <div className="text-center py-16 text-neutral-400">Cargando...</div>;

    switch (activeTab) {
      case 'notas':
        return contenedor(`📊 Notas de ${hijoActivo.estudiante_nombre}`, notas.length === 0
          ? <p className="text-center text-neutral-400 py-8">No hay notas registradas todavía</p>
          : <div className="space-y-3">{notas.map((n, i) => <NotaCard key={n.nota_id} nota={n} index={i} />)}</div>);

      case 'asistencia':
        return contenedor(`✅ Asistencia de ${hijoActivo.estudiante_nombre}`, asistencias.length === 0
          ? <p className="text-center text-neutral-400 py-8">No hay registros de asistencia</p>
          : <div className="space-y-3">{asistencias.map((a) => (
            <div key={`${a.asistencia_id}-${a.estudiante_id}`} className="flex items-center justify-between p-4 bg-stone-50 rounded-xl">
              <p className="font-semibold">{formatFecha(a.fecha)}</p>
              <span className={`text-xs font-bold px-3 py-1 rounded-full ${ESTADO_ASISTENCIA_CFG[a.estado]?.color || 'bg-stone-100 text-stone-400'}`}>
                {ESTADO_ASISTENCIA_CFG[a.estado]?.label || a.estado}
              </span>
            </div>))}</div>);

      case 'horario':
        return contenedor(`📅 Horario de ${hijoActivo.estudiante_nombre}`, horario.length === 0
          ? <p className="text-center text-neutral-400 py-8">Sin horario configurado para ese curso</p>
          : <div className="space-y-3">{horario.map((h) => (
            <div key={h.horario_id} className="flex items-center justify-between p-4 bg-stone-50 rounded-xl">
              <div>
                <p className="font-semibold capitalize">{h.dia_semana}</p>
                <p className="text-xs text-neutral-500">{h.lugar || 'Lugar por confirmar'}</p>
                {h.estado_sesion !== 'normal' && h.motivo && <p className="text-xs text-neutral-400 mt-1">{h.motivo}</p>}
              </div>
              <div className="text-right">
                <p className="text-sm font-medium text-club-green">{h.hora_inicio} - {h.hora_fin}</p>
                {h.estado_sesion === 'cancelado' && <span className="text-xs text-club-red font-semibold">Cancelado {formatFecha(h.fecha_original)}</span>}
                {h.estado_sesion === 'reprogramado' && <span className="text-xs text-club-amber font-semibold">Reprogramado: {formatFecha(h.fecha_nueva)}</span>}
              </div>
            </div>))}</div>);

      case 'observaciones':
        return contenedor(`📝 Observaciones de ${hijoActivo.estudiante_nombre}`, observaciones.length === 0
          ? <p className="text-center text-neutral-400 py-8">No hay observaciones registradas</p>
          : <div className="space-y-3">{observaciones.map((o) => (
            <div key={o.observacion_id} className="p-4 bg-stone-50 rounded-xl">
              <div className="flex items-center justify-between mb-1">
                <p className="text-xs text-neutral-400">{formatFecha(o.fecha)} · {o.autor_nombre}</p>
                <span className={`text-xs font-bold px-3 py-1 rounded-full capitalize ${GRAVEDAD_CFG[o.gravedad]}`}>{o.gravedad}</span>
              </div>
              <p className="text-sm text-neutral-700">{o.descripcion}</p>
            </div>))}</div>);

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 flex">
      <aside className="w-64 bg-club-dark-2 min-h-screen p-4 fixed left-0 top-0 bottom-0 overflow-y-auto">
        <div className="mb-8">
          <img src="/logo-ierd.png" alt="IERD Duitama" className="h-14 mx-auto" />
        </div>

        <div className="mb-6 p-4 bg-white/5 rounded-xl">
          <p className="text-white font-semibold">{user?.nombre || 'Acudiente'}</p>
          <p className="text-xs text-white/40">
            {hijos.length === 0 ? 'Sin hijos registrados' : hijos.length === 1 ? `Acudiente de ${hijos[0].estudiante_nombre}` : `${hijos.length} hijos registrados`}
          </p>
        </div>

        <nav className="space-y-1">
          {menuItems.map((item) => (
            <button key={item.id} onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center justify-between text-left px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                activeTab === item.id ? 'bg-club-green/20 text-club-green-light' : 'text-white/50 hover:bg-white/5 hover:text-white'
              }`}>
              {item.label}
              {item.badge > 0 && <span className="bg-club-amber text-white text-[10px] font-bold rounded-full px-2 py-0.5">{item.badge}</span>}
            </button>
          ))}
          <button onClick={() => setShowProfile(true)} className="w-full text-left px-4 py-3 rounded-xl text-sm font-medium text-white/50 hover:bg-white/5 hover:text-white transition-all">
            👤 Mi Perfil
          </button>
        </nav>

        <button onClick={handleLogout} className="w-full mt-8 px-4 py-3 rounded-xl text-sm font-medium text-red-400/70 hover:bg-red-500/10 hover:text-red-400 transition-all">
          🚪 Cerrar Sesión
        </button>
      </aside>

      <main className="ml-64 flex-1 p-8">
        <header className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100 mb-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-neutral-800">{menuItems.find((i) => i.id === activeTab)?.label || 'Inicio'}</h1>
              <p className="text-sm text-neutral-500">Panel del acudiente</p>
            </div>
            <button onClick={() => setShowProfile(true)} className="flex items-center gap-3 hover:bg-stone-100 p-2 rounded-xl transition-colors">
              <div className="text-right hidden sm:block">
                <p className="text-sm font-semibold text-neutral-700">{user?.nombre || 'Acudiente'}</p>
                <p className="text-[11px] text-neutral-400">Acudiente</p>
              </div>
              <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold shadow-sm overflow-hidden bg-club-green">
                {user?.foto ? <img src={user.foto} alt="Perfil" className="w-full h-full object-cover" /> : (user?.nombre?.charAt(0) || '👤')}
              </div>
            </button>
          </div>
        </header>

        {!loadingHijos && hijos.length > 0 && (
          <HijoSelector hijos={hijos} hijoActivoId={hijoActivoId} onSelect={setHijoActivoId} onAgregar={() => setShowAgregar(true)} />
        )}

        <AnimatePresence mode="wait">
          <div key={`${activeTab}-${hijoActivoId}`}>{renderContent()}</div>
        </AnimatePresence>
      </main>

      <AgregarHijoModal isOpen={showAgregar} onClose={() => setShowAgregar(false)} onCreado={handleHijoCreado} />

      <ProfileModal
        isOpen={showProfile}
        onClose={() => setShowProfile(false)}
        userData={{
          nombre: user?.nombre || '', apodo: user?.apodo || '', email: user?.email || '',
          telefono: user?.telefono || '', cumpleanos: user?.cumpleanos || '', foto: user?.foto || '', rol: user?.rol || ''
        }}
        onSave={handleProfileSave}
        onLogout={handleLogout}
        blockedFields={['nombre', 'email', 'cumpleanos', 'rol']}
      />
    </div>
  );
}
