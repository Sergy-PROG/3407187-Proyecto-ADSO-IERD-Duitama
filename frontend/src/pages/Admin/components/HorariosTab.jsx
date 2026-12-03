import { useState, useEffect } from 'react';
import { api } from '../../../services/api';
import SimpleModal from '../../../components/common/SimpleModal';

const DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];

export default function HorariosTab() {
  const [cursos, setCursos] = useState([]);
  const [campos, setCampos] = useState([]);
  const [cursoId, setCursoId] = useState('');
  const [horarioEfectivo, setHorarioEfectivo] = useState([]);
  const [loading, setLoading] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ dia_semana: 'lunes', hora_inicio: '', hora_fin: '', campo_id: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [showExcepcion, setShowExcepcion] = useState(false);
  const [excForm, setExcForm] = useState({ horario_id: '', fecha_original: '', tipo: 'cancelado', fecha_nueva: '', hora_inicio_nueva: '', hora_fin_nueva: '', motivo: '' });
  const [excError, setExcError] = useState('');

  useEffect(() => { (async () => { setCursos(await api.getCursos()); setCampos(await api.getCampos()); })(); }, []);

  const cargar = async () => {
    if (!cursoId) return;
    setLoading(true);
    setHorarioEfectivo(await api.getHorarioEfectivo(cursoId));
    setLoading(false);
  };

  useEffect(() => { cargar(); }, [cursoId]);

  const handleCreateHorario = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.createHorario({ ...form, curso_id: cursoId });
      setShowModal(false);
      setForm({ dia_semana: 'lunes', hora_inicio: '', hora_fin: '', campo_id: '' });
      await cargar();
    } catch (err) {
      setError(err.message || 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteHorario = async (id) => {
    if (!confirm('¿Eliminar esta franja de horario?')) return;
    try {
      await api.deleteHorario(id);
      await cargar();
    } catch (err) {
      alert(err.message || 'No se pudo eliminar');
    }
  };

  const openExcepcion = (horarioId, fechaOriginal) => {
    setExcForm({ horario_id: horarioId, fecha_original: fechaOriginal || '', tipo: 'cancelado', fecha_nueva: '', hora_inicio_nueva: '', hora_fin_nueva: '', motivo: '' });
    setExcError('');
    setShowExcepcion(true);
  };

  const handleCreateExcepcion = async (e) => {
    e.preventDefault();
    setExcError('');
    try {
      await api.createExcepcionHorario(excForm);
      setShowExcepcion(false);
      await cargar();
    } catch (err) {
      setExcError(err.message || 'No se pudo guardar');
    }
  };

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
      <div className="flex items-center justify-between mb-6">
        <h2 className="font-semibold text-lg">📅 Horarios</h2>
        <div className="flex items-center gap-3">
          <select value={cursoId} onChange={(e) => setCursoId(e.target.value)} className="text-sm border border-stone-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-club-green outline-none">
            <option value="">Selecciona un curso...</option>
            {cursos.map((c) => <option key={c.curso_id} value={c.curso_id}>{c.nombre_grupo} ({c.categoria_nombre})</option>)}
          </select>
          <button onClick={() => setShowModal(true)} disabled={!cursoId} className="bg-club-green hover:bg-club-green-light disabled:opacity-40 text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors">+ Franja</button>
        </div>
      </div>

      {!cursoId ? (
        <p className="text-center text-neutral-400 py-8">Elige un curso para ver/editar su horario</p>
      ) : loading ? (
        <p className="text-center text-neutral-400 py-8">Cargando...</p>
      ) : horarioEfectivo.length === 0 ? (
        <p className="text-center text-neutral-400 py-8">Este curso no tiene horario configurado</p>
      ) : (
        <div className="space-y-3">
          {horarioEfectivo.map((h, i) => (
            <div key={i} className="flex items-center justify-between p-4 bg-stone-50 rounded-xl">
              <div>
                <p className="font-semibold capitalize text-sm">{h.dia_semana}</p>
                <p className="text-xs text-neutral-500">{h.lugar || 'Lugar por confirmar'}</p>
                {h.estado_sesion === 'cancelado' && <span className="text-xs text-club-red font-semibold">Próxima sesión cancelada</span>}
                {h.estado_sesion === 'reprogramado' && <span className="text-xs text-club-amber font-semibold">Próxima sesión reprogramada</span>}
              </div>
              <div className="flex items-center gap-3">
                <p className="text-sm text-club-green font-medium">{h.hora_inicio} - {h.hora_fin}</p>
                <button onClick={() => openExcepcion(h.horario_id)} className="text-xs text-club-amber hover:underline font-semibold">Excepción</button>
                <button onClick={() => handleDeleteHorario(h.horario_id)} className="text-xs text-club-red hover:underline font-semibold">Eliminar</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <SimpleModal isOpen={showModal} onClose={() => setShowModal(false)} title="Nueva franja de horario">
        <form onSubmit={handleCreateHorario} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Día</label>
            <select value={form.dia_semana} onChange={(e) => setForm({ ...form, dia_semana: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none">
              {DIAS.map((d) => <option key={d} value={d} className="capitalize">{d}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Hora inicio</label>
              <input type="time" value={form.hora_inicio} onChange={(e) => setForm({ ...form, hora_inicio: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" required />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Hora fin</label>
              <input type="time" value={form.hora_fin} onChange={(e) => setForm({ ...form, hora_fin: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" required />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Cancha / sede</label>
            <select value={form.campo_id} onChange={(e) => setForm({ ...form, campo_id: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none">
              <option value="">Por confirmar</option>
              {campos.map((c) => <option key={c.campo_id} value={c.campo_id}>{c.nombre}</option>)}
            </select>
            {campos.length === 0 && <p className="text-[11px] text-neutral-400 mt-1">Aún no hay canchas: créalas en la pestaña «Canchas».</p>}
          </div>
          {error && <p className="text-sm text-club-red">{error}</p>}
          <button type="submit" disabled={saving} className="w-full bg-club-green hover:bg-club-green-light text-white font-semibold py-2.5 rounded-xl transition-colors disabled:opacity-50">
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </form>
      </SimpleModal>

      <SimpleModal isOpen={showExcepcion} onClose={() => setShowExcepcion(false)} title="Reprogramar / cancelar sesión">
        <form onSubmit={handleCreateExcepcion} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Fecha real afectada</label>
            <input type="date" value={excForm.fecha_original} onChange={(e) => setExcForm({ ...excForm, fecha_original: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" required />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Tipo</label>
            <select value={excForm.tipo} onChange={(e) => setExcForm({ ...excForm, tipo: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none">
              <option value="cancelado">Cancelar</option>
              <option value="reprogramado">Reprogramar</option>
            </select>
          </div>
          {excForm.tipo === 'reprogramado' && (
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">Nueva fecha</label>
                <input type="date" value={excForm.fecha_nueva} onChange={(e) => setExcForm({ ...excForm, fecha_nueva: e.target.value })} className="w-full px-2 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">Inicio</label>
                <input type="time" value={excForm.hora_inicio_nueva} onChange={(e) => setExcForm({ ...excForm, hora_inicio_nueva: e.target.value })} className="w-full px-2 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">Fin</label>
                <input type="time" value={excForm.hora_fin_nueva} onChange={(e) => setExcForm({ ...excForm, hora_fin_nueva: e.target.value })} className="w-full px-2 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" />
              </div>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Motivo</label>
            <input type="text" value={excForm.motivo} onChange={(e) => setExcForm({ ...excForm, motivo: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" placeholder="Ej: lluvia, cancha ocupada..." />
          </div>
          {excError && <p className="text-sm text-club-red">{excError}</p>}
          <button type="submit" className="w-full bg-club-amber hover:brightness-95 text-white font-semibold py-2.5 rounded-xl transition-colors">Guardar excepción</button>
        </form>
      </SimpleModal>
    </div>
  );
}
