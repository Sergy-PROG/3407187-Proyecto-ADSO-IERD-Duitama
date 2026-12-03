import { useState, useEffect } from 'react';
import { api } from '../../../services/api';
import SimpleModal from '../../../components/common/SimpleModal';

const emptyForm = { nombre: '', documento: '', sexo: '', cumpleanos: '', curso_id: '', eps: '', estado: 'activa' };

const ESTADOS = ['activa', 'pendiente', 'suspendida', 'finalizada', 'retirada'];
const COLOR_ESTADO = {
  activa: 'bg-club-green-50 text-club-green',
  pendiente: 'bg-club-amber-50 text-club-amber',
  suspendida: 'bg-club-red-50 text-club-red',
  finalizada: 'bg-stone-100 text-stone-400',
  retirada: 'bg-stone-100 text-stone-400'
};

export default function EstudiantesTab() {
  const [estudiantes, setEstudiantes] = useState([]);
  const [cursos, setCursos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [filtroCurso, setFiltroCurso] = useState('');

  const cargar = async () => {
    setLoading(true);
    const [e, c] = await Promise.all([api.getEstudiantes(), api.getCursos()]);
    setEstudiantes(e);
    setCursos(c);
    setLoading(false);
  };

  useEffect(() => { cargar(); }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setError('');
    setShowModal(true);
  };

  const openEdit = (est) => {
    setEditing(est);
    setForm({
      nombre: est.nombre, documento: est.documento, sexo: est.sexo,
      cumpleanos: est.cumpleanos ? est.cumpleanos.slice(0, 10) : '',
      curso_id: est.curso_id || '', eps: est.eps || '',
      estado: ESTADOS.includes(est.estado) ? est.estado : 'activa'
    });
    setError('');
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload = { ...form, curso_id: form.curso_id || null };
      if (editing) await api.updateEstudiante(editing.id, payload);
      else await api.createEstudiante(payload);
      setShowModal(false);
      await cargar();
    } catch (err) {
      // Acá llegan los mensajes de RN-001 (cupo lleno) cuando aplica
      setError(err.message || 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('¿Eliminar este estudiante? Se eliminan también su inscripción, pagos, asistencias y notas.')) return;
    try {
      await api.deleteEstudiante(id);
      await cargar();
    } catch (err) {
      alert(err.message || 'No se pudo eliminar');
    }
  };

  const estudiantesFiltrados = filtroCurso
    ? estudiantes.filter((e) => String(e.curso_id) === String(filtroCurso))
    : estudiantes;

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
      <div className="flex items-center justify-between mb-6">
        <h2 className="font-semibold text-lg">🎓 Estudiantes</h2>
        <div className="flex items-center gap-3">
          <select value={filtroCurso} onChange={(e) => setFiltroCurso(e.target.value)} className="text-sm border border-stone-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-club-green outline-none">
            <option value="">Todos los cursos</option>
            {cursos.map((c) => <option key={c.curso_id} value={c.curso_id}>{c.nombre_grupo} ({c.categoria_nombre})</option>)}
          </select>
          <button onClick={openCreate} className="bg-club-green hover:bg-club-green-light text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors">+ Nuevo</button>
        </div>
      </div>

      {loading ? (
        <p className="text-center text-neutral-400 py-8">Cargando...</p>
      ) : estudiantesFiltrados.length === 0 ? (
        <p className="text-center text-neutral-400 py-8">No hay estudiantes registrados</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-neutral-400 border-b border-stone-100">
              <th className="pb-3 font-medium">Nombre</th>
              <th className="pb-3 font-medium">Documento</th>
              <th className="pb-3 font-medium">Curso</th>
              <th className="pb-3 font-medium">Estado</th>
              <th className="pb-3 font-medium text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {estudiantesFiltrados.map((est) => (
              <tr key={est.id} className="border-b border-stone-50 last:border-0">
                <td className="py-3 font-medium text-neutral-700">{est.nombre}</td>
                <td className="py-3 text-neutral-500">{est.documento}</td>
                <td className="py-3 text-neutral-500">{est.nombre_grupo || 'Sin asignar'}</td>
                <td className="py-3">
                  <span className={`text-xs font-bold px-3 py-1 rounded-full ${COLOR_ESTADO[est.estado] || 'bg-stone-100 text-stone-400'}`}>
                    {est.estado}
                  </span>
                </td>
                <td className="py-3 text-right space-x-3">
                  <button onClick={() => openEdit(est)} className="text-club-green hover:underline text-xs font-semibold">Editar</button>
                  <button onClick={() => handleDelete(est.id)} className="text-club-red hover:underline text-xs font-semibold">Eliminar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <SimpleModal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Editar estudiante' : 'Nuevo estudiante'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Nombre completo</label>
            <input type="text" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Documento</label>
              <input type="text" value={form.documento} onChange={(e) => setForm({ ...form, documento: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" required disabled={!!editing} />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Sexo</label>
              <select value={form.sexo} onChange={(e) => setForm({ ...form, sexo: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" required>
                <option value="">Selecciona...</option>
                <option value="masculino">Masculino</option>
                <option value="femenino">Femenino</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Fecha de nacimiento</label>
              <input type="date" value={form.cumpleanos} onChange={(e) => setForm({ ...form, cumpleanos: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Estado de la inscripción</label>
              <select value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none">
                {ESTADOS.map((s) => <option key={s} value={s} className="capitalize">{s}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Curso</label>
            <select value={form.curso_id} onChange={(e) => setForm({ ...form, curso_id: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none">
              <option value="">Sin asignar</option>
              {cursos.map((c) => <option key={c.curso_id} value={c.curso_id}>{c.nombre_grupo} — {c.categoria_nombre} ({c.estudiantes_inscritos}/{c.cupo_maximo})</option>)}
            </select>
            <p className="text-[11px] text-neutral-400 mt-1">Los cursos son mixtos. El sistema valida el cupo. Los hijos que registra un acudiente quedan «pendiente» hasta que paguen.</p>
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">EPS (opcional)</label>
            <input type="text" value={form.eps} onChange={(e) => setForm({ ...form, eps: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" />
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
