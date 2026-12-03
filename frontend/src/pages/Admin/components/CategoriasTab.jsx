import { useState, useEffect } from 'react';
import { api } from '../../../services/api';
import SimpleModal from '../../../components/common/SimpleModal';

export default function CategoriasTab() {
  const [categorias, setCategorias] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ nombre: '', edad_minima: '', edad_maxima: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const cargar = async () => {
    setLoading(true);
    setCategorias(await api.getCategorias());
    setLoading(false);
  };

  useEffect(() => { cargar(); }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ nombre: '', edad_minima: '', edad_maxima: '' });
    setError('');
    setShowModal(true);
  };

  const openEdit = (cat) => {
    setEditing(cat);
    setForm({ nombre: cat.nombre, edad_minima: cat.edad_minima, edad_maxima: cat.edad_maxima });
    setError('');
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload = { nombre: form.nombre, edad_minima: Number(form.edad_minima), edad_maxima: Number(form.edad_maxima) };
      if (editing) await api.updateCategoria(editing.categoria_id, payload);
      else await api.createCategoria(payload);
      setShowModal(false);
      await cargar();
    } catch (err) {
      setError(err.message || 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('¿Eliminar esta categoría? Solo se puede si no tiene cursos asociados.')) return;
    try {
      await api.deleteCategoria(id);
      await cargar();
    } catch (err) {
      alert(err.message || 'No se pudo eliminar');
    }
  };

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
      <div className="flex items-center justify-between mb-6">
        <h2 className="font-semibold text-lg">🏷️ Categorías</h2>
        <button onClick={openCreate} className="bg-club-green hover:bg-club-green-light text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors">+ Nueva</button>
      </div>

      {loading ? (
        <p className="text-center text-neutral-400 py-8">Cargando...</p>
      ) : categorias.length === 0 ? (
        <p className="text-center text-neutral-400 py-8">No hay categorías registradas</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-neutral-400 border-b border-stone-100">
              <th className="pb-3 font-medium">Nombre</th>
              <th className="pb-3 font-medium">Rango de edad</th>
              <th className="pb-3 font-medium text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {categorias.map((cat) => (
              <tr key={cat.categoria_id} className="border-b border-stone-50 last:border-0">
                <td className="py-3 font-medium text-neutral-700">{cat.nombre}</td>
                <td className="py-3 text-neutral-500">{cat.edad_minima} - {cat.edad_maxima} años</td>
                <td className="py-3 text-right space-x-3">
                  <button onClick={() => openEdit(cat)} className="text-club-green hover:underline text-xs font-semibold">Editar</button>
                  <button onClick={() => handleDelete(cat.categoria_id)} className="text-club-red hover:underline text-xs font-semibold">Eliminar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <SimpleModal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Editar categoría' : 'Nueva categoría'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Nombre</label>
            <input type="text" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" placeholder="Ej: Prejuvenil" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Edad mínima</label>
              <input type="number" min="0" value={form.edad_minima} onChange={(e) => setForm({ ...form, edad_minima: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" required />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Edad máxima</label>
              <input type="number" min="0" value={form.edad_maxima} onChange={(e) => setForm({ ...form, edad_maxima: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" required />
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
