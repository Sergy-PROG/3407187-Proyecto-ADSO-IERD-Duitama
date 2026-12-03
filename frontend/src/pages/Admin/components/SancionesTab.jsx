import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { api } from '../../../services/api';
import SimpleModal from '../../../components/common/SimpleModal';
import NormasAdminTab from './NormasAdminTab';
import { formatFechaHora } from '../../../utils/fechas';
import { CATEGORIAS, TIPOS, ESTADO_EFECTIVO, ROL_LABEL } from '../../../utils/sanciones';

const input = 'w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none';
const sancionVacia = { norma_id: '', tipo: 'advertencia', duracion_dias: 15, motivo: '', evidencia: '', descargos: '' };

const Badge = ({ cfg, children }) => (
  <span className={`text-xs font-bold px-3 py-1 rounded-full whitespace-nowrap ${cfg.color}`}>{children ?? cfg.label}</span>
);

// ===== Modal: nueva sanción =====
function NuevaSancionModal({ isOpen, onClose, onCreada }) {
  const { user } = useAuth();
  const [usuarios, setUsuarios] = useState([]);
  const [normas, setNormas] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [usuario, setUsuario] = useState(null);
  const [antecedentes, setAntecedentes] = useState(null);
  const [form, setForm] = useState(sancionVacia);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    api.getUsuarios().then(setUsuarios);
    api.getNormasAdmin().then((n) => setNormas(n.filter((x) => x.activa)));
  }, [isOpen]);

  const resultados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (q.length < 2) return [];
    return usuarios.filter((u) => u.id !== user?.id && (u.nombre.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))).slice(0, 6);
  }, [busqueda, usuarios, user]);

  const elegirUsuario = async (u) => {
    setUsuario(u);
    setBusqueda('');
    setAntecedentes(null);
    try { setAntecedentes((await api.getSancionesDeUsuario(u.id)).resumen); } catch { /* sin antecedentes disponibles */ }
  };

  const elegirNorma = (id) => {
    const n = normas.find((x) => String(x.norma_id) === String(id));
    setForm({ ...form, norma_id: id, tipo: n ? n.sancion_sugerida : form.tipo });
  };

  const cerrar = () => {
    setForm(sancionVacia); setUsuario(null); setAntecedentes(null); setBusqueda(''); setError('');
    onClose();
  };

  const enviar = async (e) => {
    e.preventDefault();
    setError('');
    if (!usuario) { setError('Selecciona al usuario a sancionar'); return; }
    if (form.tipo !== 'advertencia') {
      const queHace = form.tipo === 'bloqueo_definitivo' ? 'BLOQUEAR de forma definitiva' : `SUSPENDER por ${form.duracion_dias} días`;
      if (!window.confirm(`Vas a ${queHace} la cuenta de ${usuario.nombre}. Su sesión abierta se cerrará de inmediato. ¿Confirmas?`)) return;
    }
    setSaving(true);
    try {
      await api.crearSancion({
        usuario_id: usuario.id, norma_id: Number(form.norma_id), tipo: form.tipo, motivo: form.motivo,
        evidencia: form.evidencia || undefined, descargos: form.descargos || undefined,
        duracion_dias: form.tipo === 'suspension_temporal' ? Number(form.duracion_dias) : undefined
      });
      cerrar();
      onCreada();
    } catch (err) {
      setError(err.message || 'No se pudo registrar la sanción');
    } finally {
      setSaving(false);
    }
  };

  const porCategoria = Object.keys(CATEGORIAS).map((c) => ({ c, lista: normas.filter((n) => n.categoria === c) })).filter((g) => g.lista.length);

  return (
    <SimpleModal isOpen={isOpen} onClose={cerrar} title="🛡️ Nueva sanción" wide>
      <form onSubmit={enviar} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-neutral-500 mb-1">Usuario</label>
          {usuario ? (
            <div className="flex items-center justify-between p-3 bg-stone-50 rounded-xl">
              <div>
                <p className="font-semibold text-sm text-neutral-800">{usuario.nombre} <span className="text-xs font-normal text-neutral-400">· {ROL_LABEL[usuario.rol]}</span></p>
                <p className="text-xs text-neutral-500">{usuario.email}</p>
                {antecedentes && (
                  <p className={`text-xs mt-1 font-medium ${antecedentes.total ? 'text-club-amber' : 'text-club-green'}`}>
                    {antecedentes.total
                      ? `Antecedentes: ${antecedentes.total} medida(s) · ${antecedentes.vigentes} vigente(s) · ${antecedentes.advertencias} advertencia(s) activa(s)`
                      : 'Sin antecedentes'}
                  </p>
                )}
              </div>
              <button type="button" onClick={() => { setUsuario(null); setAntecedentes(null); }} className="text-xs text-club-green font-semibold">Cambiar</button>
            </div>
          ) : (
            <div className="relative">
              <input type="text" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} className={input} placeholder="Escribe el nombre o el correo (mínimo 2 letras)" />
              {resultados.length > 0 && (
                <div className="absolute z-10 mt-1 w-full bg-white border border-stone-200 rounded-xl shadow-lg overflow-hidden">
                  {resultados.map((u) => (
                    <button type="button" key={u.id} onClick={() => elegirUsuario(u)} className="w-full text-left px-4 py-2.5 hover:bg-stone-50 text-sm">
                      <span className="font-medium text-neutral-800">{u.nombre}</span>
                      <span className="text-xs text-neutral-400"> · {ROL_LABEL[u.rol]} · {u.email}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-neutral-500 mb-1">Norma incumplida</label>
          <select value={form.norma_id} onChange={(e) => elegirNorma(e.target.value)} className={input} required>
            <option value="">Selecciona...</option>
            {porCategoria.map(({ c, lista }) => (
              <optgroup key={c} label={`${CATEGORIAS[c].icono} ${CATEGORIAS[c].label}`}>
                {lista.map((n) => <option key={n.norma_id} value={n.norma_id}>{n.codigo} · {n.titulo}</option>)}
              </optgroup>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Medida</label>
            <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })} className={input}>
              {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          {form.tipo === 'suspension_temporal' && (
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Duración (días)</label>
              <input type="number" min="1" max="365" value={form.duracion_dias} onChange={(e) => setForm({ ...form, duracion_dias: e.target.value })} className={input} required />
            </div>
          )}
        </div>
        <p className="text-xs text-neutral-500 bg-stone-50 rounded-xl p-3">
          <strong>Efecto:</strong> {TIPOS[form.tipo].efecto} Se le avisa por correo (a sus acudientes, si es estudiante).
        </p>

        <div>
          <label className="block text-xs font-medium text-neutral-500 mb-1">Hechos concretos que motivan la medida (mínimo 20 caracteres)</label>
          <textarea value={form.motivo} onChange={(e) => setForm({ ...form, motivo: e.target.value })} rows={3} className={input} required />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Evidencia (enlace o descripción, opcional)</label>
            <input type="text" value={form.evidencia} onChange={(e) => setForm({ ...form, evidencia: e.target.value })} className={input} />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Descargos del usuario (si ya los dio)</label>
            <input type="text" value={form.descargos} onChange={(e) => setForm({ ...form, descargos: e.target.value })} className={input} />
          </div>
        </div>

        {error && <p className="text-sm text-club-red">{error}</p>}
        <button type="submit" disabled={saving} className="w-full bg-club-red hover:opacity-90 text-white font-semibold py-2.5 rounded-xl disabled:opacity-50">
          {saving ? 'Registrando...' : 'Registrar sanción'}
        </button>
      </form>
    </SimpleModal>
  );
}

// ===== Modal: detalle, descargos y revocación =====
function DetalleSancionModal({ sancion, onClose, onCambio }) {
  const [descargos, setDescargos] = useState('');
  const [evidencia, setEvidencia] = useState('');
  const [motivoRev, setMotivoRev] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDescargos(sancion?.descargos || '');
    setEvidencia(sancion?.evidencia || '');
    setMotivoRev('');
    setError('');
  }, [sancion]);

  if (!sancion) return null;
  const activa = sancion.estado === 'activa';

  const ejecutar = async (fn) => {
    setError('');
    setSaving(true);
    try { await fn(); onCambio(); } catch (err) { setError(err.message || 'No se pudo completar la acción'); } finally { setSaving(false); }
  };

  const fila = (titulo, valor) => valor ? (
    <div><dt className="text-xs text-neutral-400">{titulo}</dt><dd className="text-sm text-neutral-800 whitespace-pre-wrap">{valor}</dd></div>
  ) : null;

  return (
    <SimpleModal isOpen={Boolean(sancion)} onClose={onClose} title={`Sanción #${sancion.sancion_id}`} wide>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge cfg={TIPOS[sancion.tipo]} />
          <Badge cfg={ESTADO_EFECTIVO[sancion.estado_efectivo]} />
        </div>
        <dl className="grid grid-cols-2 gap-3">
          {fila('Usuario', `${sancion.usuario_nombre} (${ROL_LABEL[sancion.usuario_rol]}) · ${sancion.usuario_email}`)}
          {fila('Norma', `${sancion.norma_codigo} · ${sancion.norma_titulo}`)}
          {fila('Desde', formatFechaHora(sancion.fecha_inicio))}
          {fila('Hasta', sancion.fecha_fin ? formatFechaHora(sancion.fecha_fin) : (sancion.tipo === 'bloqueo_definitivo' ? 'Hasta que se revoque' : '—'))}
          {fila('Registrada por', sancion.creada_por_nombre)}
        </dl>
        <dl className="space-y-3">
          {fila('Hechos', sancion.motivo)}
          {fila('Evidencia', !activa ? sancion.evidencia : null)}
          {fila('Descargos del usuario', !activa ? sancion.descargos : null)}
        </dl>

        {sancion.estado === 'revocada' && (
          <div className="bg-club-green-50 border border-club-green/30 rounded-xl p-3 text-sm">
            <p className="font-semibold text-club-green">Revocada por {sancion.revocada_por_nombre} el {formatFechaHora(sancion.fecha_revocacion)}</p>
            <p className="text-neutral-600 mt-1">{sancion.motivo_revocacion}</p>
          </div>
        )}

        {activa && (
          <>
            <div className="border-t border-stone-100 pt-4 space-y-3">
              <p className="text-sm font-semibold text-neutral-700">Complementar (debido proceso)</p>
              <textarea value={descargos} onChange={(e) => setDescargos(e.target.value)} rows={2} className={input} placeholder="Descargos del usuario: su versión de los hechos" />
              <input type="text" value={evidencia} onChange={(e) => setEvidencia(e.target.value)} className={input} placeholder="Evidencia (enlace o descripción)" />
              <button disabled={saving} onClick={() => ejecutar(() => api.actualizarSancion(sancion.sancion_id, { descargos, evidencia }))} className="text-sm font-semibold text-club-green border border-club-green/30 px-4 py-2 rounded-xl hover:bg-club-green-50 disabled:opacity-50">Guardar descargos y evidencia</button>
            </div>
            <div className="border-t border-stone-100 pt-4 space-y-3">
              <p className="text-sm font-semibold text-neutral-700">Revocar la medida</p>
              <p className="text-xs text-neutral-500">Restablece el acceso de inmediato. La sanción queda en el historial como revocada (no se borra).</p>
              <textarea value={motivoRev} onChange={(e) => setMotivoRev(e.target.value)} rows={2} className={input} placeholder="Motivo de la revocación (mínimo 10 caracteres)" />
              <button disabled={saving} onClick={() => ejecutar(() => api.revocarSancion(sancion.sancion_id, motivoRev))} className="text-sm font-semibold text-white bg-club-green hover:bg-club-green-light px-4 py-2 rounded-xl disabled:opacity-50">Revocar sanción</button>
            </div>
          </>
        )}
        {error && <p className="text-sm text-club-red">{error}</p>}
      </div>
    </SimpleModal>
  );
}

// ===== Pestaña =====
export default function SancionesTab() {
  const [vista, setVista] = useState('sanciones');
  const [sanciones, setSanciones] = useState([]);
  const [resumen, setResumen] = useState(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [estado, setEstado] = useState('');
  const [tipo, setTipo] = useState('');
  const [recarga, setRecarga] = useState(0);
  const [showNueva, setShowNueva] = useState(false);
  const [detalle, setDetalle] = useState(null);

  useEffect(() => {
    let vigente = true;
    const t = setTimeout(async () => {
      setLoading(true);
      const lista = await api.getSanciones({ q, estado, tipo });
      if (vigente) { setSanciones(lista); setLoading(false); }
    }, q ? 300 : 0);
    return () => { vigente = false; clearTimeout(t); };
  }, [q, estado, tipo, recarga]);

  useEffect(() => {
    api.getSancionesResumen().then(setResumen).catch(() => setResumen(null));
  }, [recarga]);

  const refrescar = () => setRecarga((n) => n + 1);

  const pestana = (id, label) => (
    <button onClick={() => setVista(id)} className={`px-5 py-2 rounded-xl text-sm font-semibold transition-colors ${vista === id ? 'bg-club-green text-white' : 'bg-stone-100 text-neutral-600 hover:bg-stone-200'}`}>{label}</button>
  );

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-1">
        <h2 className="font-semibold text-lg">🛡️ Sanciones y normas</h2>
        <div className="flex gap-2">{pestana('sanciones', 'Sanciones')}{pestana('normas', 'Normas')}</div>
      </div>
      <p className="text-xs text-neutral-400 mb-6">Módulo exclusivo del administrador. Las medidas nunca se borran: se revocan, y su historial queda registrado.</p>

      {vista === 'normas' ? <NormasAdminTab /> : (
        <>
          {resumen && (
            <div className="grid grid-cols-3 gap-3 mb-6">
              <div className="bg-club-red-50 rounded-xl p-4 text-center"><p className="text-2xl font-extrabold text-club-red">{resumen.vigentes}</p><p className="text-xs text-neutral-500">Medidas vigentes</p></div>
              <div className="bg-club-amber-50 rounded-xl p-4 text-center"><p className="text-2xl font-extrabold text-club-amber">{resumen.advertencias_30d}</p><p className="text-xs text-neutral-500">Advertencias (30 días)</p></div>
              <div className="bg-stone-50 rounded-xl p-4 text-center"><p className="text-2xl font-extrabold text-neutral-700">{resumen.total}</p><p className="text-xs text-neutral-500">Total registradas</p></div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 mb-4">
            <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o correo..." className="flex-1 min-w-[200px] px-4 py-2 border border-stone-200 rounded-xl text-sm" />
            <select value={estado} onChange={(e) => setEstado(e.target.value)} className="px-3 py-2 border border-stone-200 rounded-xl text-sm">
              <option value="">Todas</option><option value="vigentes">Vigentes</option><option value="historial">Historial</option>
            </select>
            <select value={tipo} onChange={(e) => setTipo(e.target.value)} className="px-3 py-2 border border-stone-200 rounded-xl text-sm">
              <option value="">Todas las medidas</option>
              {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            <button onClick={() => setShowNueva(true)} className="bg-club-red hover:opacity-90 text-white text-sm font-semibold px-4 py-2 rounded-xl">+ Nueva sanción</button>
          </div>

          {loading ? <p className="text-center text-neutral-400 py-8">Cargando...</p> : sanciones.length === 0 ? (
            <p className="text-center text-neutral-400 py-8">No hay sanciones que coincidan</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-neutral-400 border-b border-stone-100">
                    <th className="pb-3 font-medium">Usuario</th><th className="pb-3 font-medium">Norma</th><th className="pb-3 font-medium">Medida</th>
                    <th className="pb-3 font-medium">Vigencia</th><th className="pb-3 font-medium">Estado</th><th className="pb-3 font-medium text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {sanciones.map((s) => (
                    <tr key={s.sancion_id} className="border-b border-stone-50">
                      <td className="py-3"><p className="font-medium text-neutral-700">{s.usuario_nombre}</p><p className="text-xs text-neutral-400">{ROL_LABEL[s.usuario_rol]}</p></td>
                      <td className="py-3 text-neutral-600"><span className="font-semibold text-club-green">{s.norma_codigo}</span> <span className="text-xs">{s.norma_titulo}</span></td>
                      <td className="py-3"><Badge cfg={TIPOS[s.tipo]} /></td>
                      <td className="py-3 text-xs text-neutral-500">{formatFechaHora(s.fecha_inicio)}{s.fecha_fin ? <><br />→ {formatFechaHora(s.fecha_fin)}</> : s.tipo === 'bloqueo_definitivo' ? <><br />→ indefinida</> : null}</td>
                      <td className="py-3"><Badge cfg={ESTADO_EFECTIVO[s.estado_efectivo]} /></td>
                      <td className="py-3 text-right"><button onClick={() => setDetalle(s)} className="text-club-green hover:underline text-xs font-semibold">Ver / gestionar</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <NuevaSancionModal isOpen={showNueva} onClose={() => setShowNueva(false)} onCreada={refrescar} />
      <DetalleSancionModal sancion={detalle} onClose={() => setDetalle(null)} onCambio={() => { setDetalle(null); refrescar(); }} />
    </div>
  );
}
