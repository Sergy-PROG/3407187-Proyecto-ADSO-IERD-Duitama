import { useState, useEffect } from 'react';
import { api } from '../../../services/api';
import { hoyISO } from '../../../utils/fechas';
import SimpleModal from '../../../components/common/SimpleModal';

export default function NotasTab({ soloProfesorId } = {}) {
  const [cursos, setCursos] = useState([]);
  const [especialidades, setEspecialidades] = useState([]);
  const [cursoId, setCursoId] = useState('');
  const [estudiantesDelCurso, setEstudiantesDelCurso] = useState([]);
  const [notas, setNotas] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [estudianteId, setEstudianteId] = useState('');
  const [fecha, setFecha] = useState(hoyISO());
  const [calificaciones, setCalificaciones] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const [c, e] = await Promise.all([api.getCursos(), api.getEspecialidades()]);
      setCursos(soloProfesorId ? c.filter((curso) => curso.profesor_id === soloProfesorId) : c);
      setEspecialidades(e);
    })();
  }, [soloProfesorId]);

  const cargarNotasDelCurso = async (id) => {
    if (!id) { setNotas([]); setEstudiantesDelCurso([]); return; }
    setLoading(true);
    const [n, alumnos] = await Promise.all([api.getNotasByCurso(id), api.getEstudiantes({ curso_id: id, estado: 'activa' })]);
    setNotas(n);
    setEstudiantesDelCurso(alumnos); // solo se califica a inscripciones activas
    setLoading(false);
  };

  useEffect(() => { cargarNotasDelCurso(cursoId); }, [cursoId]);

  const openCreate = () => {
    setEstudianteId('');
    setFecha(hoyISO());
    setCalificaciones({});
    setError('');
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const detalle = Object.entries(calificaciones)
      .filter(([, val]) => val !== '' && val !== undefined)
      .map(([especialidad_id, calificacion]) => ({ especialidad_id: Number(especialidad_id), calificacion: Number(calificacion) }));

    if (!estudianteId || detalle.length === 0) {
      setError('Selecciona el estudiante y califica al menos una especialidad.');
      return;
    }

    setSaving(true);
    try {
      await api.createNota({ estudiante_id: Number(estudianteId), fecha, detalle });
      setShowModal(false);
      await cargarNotasDelCurso(cursoId);
    } catch (err) {
      setError(err.message || 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('¿Eliminar esta nota?')) return;
    try {
      await api.deleteNota(id);
      await cargarNotasDelCurso(cursoId);
    } catch (err) {
      alert(err.message || 'No se pudo eliminar');
    }
  };

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
      <div className="flex items-center justify-between mb-6">
        <h2 className="font-semibold text-lg">📊 Notas</h2>
        <div className="flex items-center gap-3">
          <select value={cursoId} onChange={(e) => setCursoId(e.target.value)} className="text-sm border border-stone-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-club-green outline-none">
            <option value="">Selecciona un curso...</option>
            {cursos.map((c) => <option key={c.curso_id} value={c.curso_id}>{c.nombre_grupo} ({c.categoria_nombre})</option>)}
          </select>
          <button onClick={openCreate} disabled={!cursoId} className="bg-club-green hover:bg-club-green-light disabled:opacity-40 text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors">+ Registrar nota</button>
        </div>
      </div>

      {!cursoId ? (
        <p className="text-center text-neutral-400 py-8">Elige un curso para ver sus notas</p>
      ) : loading ? (
        <p className="text-center text-neutral-400 py-8">Cargando...</p>
      ) : notas.length === 0 ? (
        <p className="text-center text-neutral-400 py-8">Este curso no tiene notas registradas todavía</p>
      ) : (
        <div className="space-y-3">
          {notas.map((n) => {
            const detalle = typeof n.detalle === 'string' ? JSON.parse(n.detalle) : n.detalle;
            return (
              <div key={n.nota_id} className="p-4 bg-stone-50 rounded-xl">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <p className="font-semibold text-sm">{n.estudiante_nombre || `Estudiante #${n.estudiante_id}`}</p>
                    <p className="text-xs text-neutral-400">{new Date(n.fecha).toLocaleDateString('es-CO')} · registrada por {n.profesor_nombre}</p>
                  </div>
                  <button onClick={() => handleDelete(n.nota_id)} className="text-club-red hover:underline text-xs font-semibold">Eliminar</button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {detalle.map((d) => (
                    <span key={d.especialidad_id} className="text-xs bg-white border border-stone-200 rounded-full px-3 py-1">
                      {d.especialidad}: <b>{d.calificacion}</b>
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <SimpleModal isOpen={showModal} onClose={() => setShowModal(false)} title="Registrar nota">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Estudiante</label>
            <select value={estudianteId} onChange={(e) => setEstudianteId(e.target.value)} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" required>
              <option value="">Selecciona...</option>
              {estudiantesDelCurso.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Fecha</label>
            <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" required />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-2">Calificación por especialidad (0-10)</label>
            <div className="space-y-2">
              {especialidades.map((esp) => (
                <div key={esp.especialidad_id} className="flex items-center justify-between gap-3">
                  <span className="text-sm text-neutral-600">{esp.nombre}</span>
                  <input
                    type="number" min="0" max="10" step="0.1"
                    value={calificaciones[esp.especialidad_id] || ''}
                    onChange={(e) => setCalificaciones({ ...calificaciones, [esp.especialidad_id]: e.target.value })}
                    className="w-20 px-3 py-1.5 border border-stone-200 rounded-lg text-center focus:ring-2 focus:ring-club-green outline-none"
                  />
                </div>
              ))}
              {especialidades.length === 0 && <p className="text-xs text-club-amber">No hay especialidades en el catálogo — créalas primero.</p>}
            </div>
          </div>
          {error && <p className="text-sm text-club-red">{error}</p>}
          <button type="submit" disabled={saving} className="w-full bg-club-green hover:bg-club-green-light text-white font-semibold py-2.5 rounded-xl transition-colors disabled:opacity-50">
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </form>
      </SimpleModal>
    </div>
  );
}
