import { useState, useEffect, useCallback } from 'react';
import { api } from '../../../services/api';
import { formatFecha } from '../../../utils/fechas';

const GRAVEDAD = {
  leve: { label: 'Leve', color: 'bg-club-amber-50 text-club-amber' },
  moderada: { label: 'Moderada', color: 'bg-orange-50 text-orange-600' },
  grave: { label: 'Grave', color: 'bg-club-red-50 text-club-red' }
};
const input = 'w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none';

// Observaciones sobre un estudiante (conducta, actitud, aspectos a mejorar). Las ve el acudiente.
// El profesor las escribe solo sobre estudiantes de sus cursos; el administrador, sobre cualquiera.
// Recordatorio de la política de privacidad (norma N-05): sin datos sensibles ni innecesarios.
export default function ObservacionesTab({ soloProfesorId } = {}) {
  const [cursos, setCursos] = useState([]);
  const [cursoId, setCursoId] = useState('');
  const [estudiantes, setEstudiantes] = useState([]);
  const [estudianteId, setEstudianteId] = useState('');
  const [lista, setLista] = useState([]);
  const [form, setForm] = useState({ descripcion: '', gravedad: 'leve' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const c = await api.getCursos();
      setCursos(soloProfesorId ? c.filter((x) => x.profesor_id === soloProfesorId) : c);
    })();
  }, [soloProfesorId]);

  const elegirCurso = async (id) => {
    setCursoId(id);
    setEstudianteId('');
    setLista([]);
    setEstudiantes(id ? await api.getEstudiantes({ curso_id: id, estado: 'activa' }) : []);
  };

  const cargarLista = useCallback(async (id) => {
    if (!id) { setLista([]); return; }
    try { setLista(await api.getObservaciones(id)); } catch (err) { setError(err.message); }
  }, []);

  const elegirEstudiante = (id) => {
    setEstudianteId(id);
    setError('');
    cargarLista(id);
  };

  const guardar = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.createObservacion({ estudiante_id: Number(estudianteId), descripcion: form.descripcion, gravedad: form.gravedad });
      setForm({ descripcion: '', gravedad: 'leve' });
      await cargarLista(estudianteId);
    } catch (err) {
      setError(err.message || 'No se pudo guardar la observación');
    } finally {
      setSaving(false);
    }
  };

  const eliminar = async (o) => {
    if (!window.confirm('¿Eliminar esta observación?')) return;
    try {
      await api.deleteObservacion(o.observacion_id);
      await cargarLista(estudianteId);
    } catch (err) {
      alert(err.message || 'No se pudo eliminar');
    }
  };

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
      <h2 className="font-semibold text-lg mb-1">📝 Observaciones</h2>
      <p className="text-xs text-neutral-400 mb-6">
        Las observaciones las ve el acudiente del estudiante. Escribe solo lo pertinente para la formación deportiva:
        no incluyas diagnósticos médicos ni datos personales innecesarios (norma N-05 de la política de privacidad).
      </p>

      <div className="grid md:grid-cols-2 gap-3 mb-6">
        <div>
          <label className="block text-xs font-medium text-neutral-500 mb-1">Curso</label>
          <select value={cursoId} onChange={(e) => elegirCurso(e.target.value)} className={input}>
            <option value="">Selecciona un curso...</option>
            {cursos.map((c) => <option key={c.curso_id} value={c.curso_id}>{c.nombre_grupo} — {c.categoria_nombre}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-neutral-500 mb-1">Estudiante</label>
          <select value={estudianteId} onChange={(e) => elegirEstudiante(e.target.value)} className={input} disabled={!cursoId}>
            <option value="">{cursoId ? (estudiantes.length ? 'Selecciona un estudiante...' : 'Sin estudiantes activos') : 'Primero elige el curso'}</option>
            {estudiantes.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
          </select>
        </div>
      </div>

      {estudianteId && (
        <>
          <form onSubmit={guardar} className="space-y-3 mb-6">
            <textarea value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} rows={3} className={input} placeholder="Escribe la observación..." required />
            <div className="flex flex-wrap items-center gap-3">
              <select value={form.gravedad} onChange={(e) => setForm({ ...form, gravedad: e.target.value })} className="px-3 py-2 border border-stone-200 rounded-xl text-sm">
                {Object.entries(GRAVEDAD).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
              <button type="submit" disabled={saving} className="bg-club-green hover:bg-club-green-light text-white text-sm font-semibold px-5 py-2 rounded-xl disabled:opacity-50">
                {saving ? 'Guardando...' : 'Guardar observación'}
              </button>
            </div>
            {error && <p className="text-sm text-club-red">{error}</p>}
          </form>

          {lista.length === 0 ? <p className="text-center text-neutral-400 py-6">Este estudiante no tiene observaciones</p> : (
            <div className="space-y-3">
              {lista.map((o) => (
                <div key={o.observacion_id} className="p-4 bg-stone-50 rounded-xl">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-xs text-neutral-400">{formatFecha(o.fecha)} · {o.autor_nombre}</p>
                    <span className={`text-xs font-bold px-3 py-1 rounded-full ${GRAVEDAD[o.gravedad]?.color}`}>{GRAVEDAD[o.gravedad]?.label}</span>
                  </div>
                  <p className="text-sm text-neutral-700">{o.descripcion}</p>
                  <button onClick={() => eliminar(o)} className="text-xs text-club-red hover:underline mt-2">Eliminar</button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
