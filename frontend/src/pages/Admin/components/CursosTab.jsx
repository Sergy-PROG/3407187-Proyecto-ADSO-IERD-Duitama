import { useState, useEffect } from 'react';
import { api } from '../../../services/api';
import SimpleModal from '../../../components/common/SimpleModal';

const emptyForm = { categoria_id: '', nombre_grupo: '', profesor_id: '', cupo_maximo: 25 };

export default function CursosTab() {
  const [cursos, setCursos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [profesores, setProfesores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const cargar = async () => {
    setLoading(true);
    const [c, cat, prof] = await Promise.all([api.getCursos(), api.getCategorias(), api.getProfesores()]);
    setCursos(c);
    setCategorias(cat);
    setProfesores(prof);
    setLoading(false);
  };

  useEffect(() => { cargar(); }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setError('');
    setShowModal(true);
  };

  const openEdit = (curso) => {
    setEditing(curso);
    setForm({
      categoria_id: curso.categoria_id,
      nombre_grupo: curso.nombre_grupo,
      profesor_id: curso.profesor_id || '',
      cupo_maximo: curso.cupo_maximo
    });
    setError('');
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload = { ...form, profesor_id: form.profesor_id || null, cupo_maximo: Number(form.cupo_maximo) };
      if (editing) await api.updateCurso(editing.curso_id, payload);
      else await api.createCurso(payload);
      setShowModal(false);
      await cargar();
    } catch (err) {
      // Acá llegan los mensajes reales de los triggers: cupo, género, máx. 3 grupos por profesor
      setError(err.message || 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('¿Eliminar este curso? Solo se puede si no tiene estudiantes inscritos.')) return;
    try {
      await api.deleteCurso(id);
      await cargar();
    } catch (err) {
      alert(err.message || 'No se pudo eliminar');
    }
  };

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
      <div className="flex items-center justify-between mb-6">
        <h2 className="font-semibold text-lg">🏟️ Cursos / Grupos</h2>
        <button onClick={openCreate} className="bg-club-green hover:bg-club-green-light text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors">+ Nuevo</button>
      </div>

      {loading ? (
        <p className="text-center text-neutral-400 py-8">Cargando...</p>
      ) : cursos.length === 0 ? (
        <p className="text-center text-neutral-400 py-8">No hay cursos registrados. Crea primero una categoría.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-neutral-400 border-b border-stone-100">
              <th className="pb-3 font-medium">Grupo</th>
              <th className="pb-3 font-medium">Categoría</th>
              <th className="pb-3 font-medium">Profesor</th>
              <th className="pb-3 font-medium">Cupo</th>
              <th className="pb-3 font-medium text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {cursos.map((curso) => (
              <tr key={curso.curso_id} className="border-b border-stone-50 last:border-0">
                <td className="py-3 font-medium text-neutral-700">{curso.nombre_grupo}</td>
                <td className="py-3 text-neutral-500">{curso.categoria_nombre}</td>
                <td className="py-3 text-neutral-500">{curso.profesor_nombre || 'Sin asignar'}</td>
                <td className="py-3 text-neutral-500">{curso.estudiantes_inscritos}/{curso.cupo_maximo}</td>
                <td className="py-3 text-right space-x-3">
                  <button onClick={() => openEdit(curso)} className="text-club-green hover:underline text-xs font-semibold">Editar</button>
                  <button onClick={() => handleDelete(curso.curso_id)} className="text-club-red hover:underline text-xs font-semibold">Eliminar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <SimpleModal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Editar curso' : 'Nuevo curso'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Categoría</label>
            <select value={form.categoria_id} onChange={(e) => setForm({ ...form, categoria_id: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" required>
              <option value="">Selecciona...</option>
              {categorias.map((c) => <option key={c.categoria_id} value={c.categoria_id}>{c.nombre}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Nombre del grupo</label>
            <input type="text" value={form.nombre_grupo} onChange={(e) => setForm({ ...form, nombre_grupo: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" placeholder="Ej: 101" required />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Profesor (opcional)</label>
            <select value={form.profesor_id} onChange={(e) => setForm({ ...form, profesor_id: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none">
              <option value="">Sin asignar</option>
              {profesores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
            <p className="text-[11px] text-neutral-400 mt-1">Un profesor no puede tener más de 3 grupos a la vez.</p>
          </div>
          <div className="grid grid-cols-1 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Cupo máximo <span className="text-neutral-400">(los cursos son mixtos)</span></label>
              <input type="number" min="1" value={form.cupo_maximo} onChange={(e) => setForm({ ...form, cupo_maximo: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" required />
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
