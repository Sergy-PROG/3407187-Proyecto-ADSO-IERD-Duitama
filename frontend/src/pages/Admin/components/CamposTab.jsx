import { useState, useEffect } from 'react';
import { api } from '../../../services/api';
import SimpleModal from '../../../components/common/SimpleModal';

const emptyForm = { nombre: '', ubicacion: '' };
const input = 'w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none';

// Catálogo de canchas/sedes: los horarios apuntan a una cancha de esta lista
// (en vez de repetir el nombre escrito a mano en cada horario).
export default function CamposTab() {
  const [campos, setCampos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const cargar = async () => {
    setLoading(true);
    setCampos(await api.getCampos());
    setLoading(false);
  };
  useEffect(() => { cargar(); }, []);

  const abrir = (campo) => {
    setEditing(campo);
    setForm(campo ? { nombre: campo.nombre, ubicacion: campo.ubicacion || '' } : emptyForm);
    setError('');
    setShowModal(true);
  };

  const guardar = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (editing) await api.updateCampo(editing.campo_id, form);
      else await api.createCampo(form);
      setShowModal(false);
      await cargar();
    } catch (err) {
      setError(err.message || 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  };

  const eliminar = async (campo) => {
    if (!window.confirm(`¿Eliminar la cancha "${campo.nombre}"? Los horarios que la usan quedarán "por confirmar".`)) return;
    try {
      await api.deleteCampo(campo.campo_id);
      await cargar();
    } catch (err) {
      alert(err.message || 'No se pudo eliminar');
    }
  };

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
      <div className="flex items-center justify-between mb-6">
        <h2 className="font-semibold text-lg">🏟️ Canchas y sedes</h2>
        <button onClick={() => abrir(null)} className="bg-club-green hover:bg-club-green-light text-white text-sm font-semibold px-4 py-2 rounded-xl">+ Nueva cancha</button>
      </div>

      {loading ? <p className="text-center text-neutral-400 py-8">Cargando...</p> : campos.length === 0 ? (
        <p className="text-center text-neutral-400 py-8">Todavía no hay canchas registradas</p>
      ) : (
        <div className="space-y-2">
          {campos.map((c) => (
            <div key={c.campo_id} className="flex items-center justify-between p-4 bg-stone-50 rounded-xl">
              <div>
                <p className="font-semibold text-sm text-neutral-700">{c.nombre}</p>
                <p className="text-xs text-neutral-400">{c.ubicacion || 'Sin dirección'}</p>
              </div>
              <div className="space-x-3">
                <button onClick={() => abrir(c)} className="text-club-green hover:underline text-xs font-semibold">Editar</button>
                <button onClick={() => eliminar(c)} className="text-club-red hover:underline text-xs font-semibold">Eliminar</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <SimpleModal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Editar cancha' : 'Nueva cancha'}>
        <form onSubmit={guardar} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Nombre</label>
            <input type="text" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} className={input} required />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Dirección / ubicación</label>
            <input type="text" value={form.ubicacion} onChange={(e) => setForm({ ...form, ubicacion: e.target.value })} className={input} />
          </div>
          {error && <p className="text-sm text-club-red">{error}</p>}
          <button type="submit" disabled={saving} className="w-full bg-club-green hover:bg-club-green-light text-white font-semibold py-2.5 rounded-xl disabled:opacity-50">
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </form>
      </SimpleModal>
    </div>
  );
}
