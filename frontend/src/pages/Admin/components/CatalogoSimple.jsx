import { useState, useEffect } from 'react';
import SimpleModal from '../../../components/common/SimpleModal';

// Catálogo genérico de "solo nombre" — RF-008 (especialidades) y RF-024
// (tipos de pago) son estructuralmente idénticos, así que comparten este
// mismo componente en vez de duplicar código.
export default function CatalogoSimple({ titulo, icono, getAll, createOne, deleteOne, idField }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [nombre, setNombre] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const cargar = async () => {
    setLoading(true);
    setItems(await getAll());
    setLoading(false);
  };

  useEffect(() => { cargar(); }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    if (!nombre.trim()) return;
    setSaving(true);
    try {
      await createOne({ nombre: nombre.trim() });
      setNombre('');
      setShowModal(false);
      await cargar();
    } catch (err) {
      setError(err.message || 'No se pudo crear');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('¿Eliminar este elemento?')) return;
    try {
      await deleteOne(id);
      await cargar();
    } catch (err) {
      alert(err.message || 'No se pudo eliminar (puede estar en uso)');
    }
  };

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
      <div className="flex items-center justify-between mb-6">
        <h2 className="font-semibold text-lg">{icono} {titulo}</h2>
        <button onClick={() => setShowModal(true)} className="bg-club-green hover:bg-club-green-light text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors">
          + Nuevo
        </button>
      </div>

      {loading ? (
        <p className="text-center text-neutral-400 py-8">Cargando...</p>
      ) : items.length === 0 ? (
        <p className="text-center text-neutral-400 py-8">No hay elementos registrados</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {items.map((item) => (
            <span key={item[idField]} className="flex items-center gap-2 bg-stone-50 border border-stone-200 rounded-full px-4 py-2 text-sm">
              {item.nombre}
              <button onClick={() => handleDelete(item[idField])} className="text-club-red/60 hover:text-club-red">✕</button>
            </span>
          ))}
        </div>
      )}

      <SimpleModal isOpen={showModal} onClose={() => setShowModal(false)} title={`Nuevo: ${titulo}`}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Nombre</label>
            <input
              type="text" value={nombre} onChange={(e) => setNombre(e.target.value)}
              className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none"
              autoFocus required
            />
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
