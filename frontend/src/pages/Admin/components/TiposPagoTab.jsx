import { useState, useEffect } from 'react';
import { api } from '../../../services/api';
import SimpleModal from '../../../components/common/SimpleModal';
import { formatCOP } from '../../../utils/fechas';

const emptyForm = { nombre: '', valor_base: '', requerido_acceso: false, orden: 100 };
const input = 'w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none';

// Conceptos de cobro. Aquí se define el PRECIO de cada concepto y cuáles son
// obligatorios para que el estudiante tenga acceso (inscripción y matrícula).
export default function TiposPagoTab() {
  const [tipos, setTipos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const cargar = async () => {
    setLoading(true);
    setTipos(await api.getTiposPago());
    setLoading(false);
  };
  useEffect(() => { cargar(); }, []);

  const abrir = (t) => {
    setEditing(t);
    setForm(t ? { nombre: t.nombre, valor_base: t.valor_base, requerido_acceso: Boolean(t.requerido_acceso), orden: t.orden } : emptyForm);
    setError('');
    setShowModal(true);
  };

  const guardar = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload = { ...form, valor_base: Number(form.valor_base) || 0, orden: Number(form.orden) || 100 };
      if (editing) await api.updateTipoPago(editing.tipo_pago_id, payload);
      else await api.createTipoPago(payload);
      setShowModal(false);
      await cargar();
    } catch (err) {
      setError(err.message || 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  };

  const eliminar = async (t) => {
    if (!window.confirm(`¿Eliminar el concepto "${t.nombre}"?`)) return;
    try {
      await api.deleteTipoPago(t.tipo_pago_id);
      await cargar();
    } catch (err) {
      alert(err.message || 'No se pudo eliminar');
    }
  };

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
      <div className="flex items-center justify-between mb-2">
        <h2 className="font-semibold text-lg">💰 Conceptos de pago</h2>
        <button onClick={() => abrir(null)} className="bg-club-green hover:bg-club-green-light text-white text-sm font-semibold px-4 py-2 rounded-xl">+ Nuevo concepto</button>
      </div>
      <p className="text-xs text-neutral-400 mb-6">
        Los conceptos marcados como <strong>requeridos para el acceso</strong> (inscripción y matrícula) se cobran automáticamente cuando un
        acudiente registra a un hijo; el estudiante entra cuando todos estén pagados, en el orden indicado. Cambiar un valor solo afecta los cobros nuevos.
      </p>

      {loading ? <p className="text-center text-neutral-400 py-8">Cargando...</p> : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-neutral-400 border-b border-stone-100">
              <th className="pb-3 font-medium">Concepto</th>
              <th className="pb-3 font-medium">Valor base</th>
              <th className="pb-3 font-medium">Requerido</th>
              <th className="pb-3 font-medium">Orden</th>
              <th className="pb-3 font-medium text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {tipos.map((t) => (
              <tr key={t.tipo_pago_id} className="border-b border-stone-50">
                <td className="py-3 font-medium text-neutral-700 capitalize">{t.nombre}</td>
                <td className="py-3 text-neutral-600">{formatCOP(t.valor_base)}</td>
                <td className="py-3">{t.requerido_acceso ? <span className="text-xs font-bold px-3 py-1 rounded-full bg-club-green-50 text-club-green">Sí</span> : <span className="text-xs text-neutral-400">No</span>}</td>
                <td className="py-3 text-neutral-500">{t.orden}</td>
                <td className="py-3 text-right space-x-3">
                  <button onClick={() => abrir(t)} className="text-club-green hover:underline text-xs font-semibold">Editar</button>
                  <button onClick={() => eliminar(t)} className="text-club-red hover:underline text-xs font-semibold">Eliminar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <SimpleModal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Editar concepto' : 'Nuevo concepto'}>
        <form onSubmit={guardar} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Nombre</label>
            <input type="text" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} className={input} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Valor base (COP)</label>
              <input type="number" min="0" step="1000" value={form.valor_base} onChange={(e) => setForm({ ...form, valor_base: e.target.value })} className={input} required />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Orden de pago</label>
              <input type="number" min="1" value={form.orden} onChange={(e) => setForm({ ...form, orden: e.target.value })} className={input} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-neutral-600">
            <input type="checkbox" checked={form.requerido_acceso} onChange={(e) => setForm({ ...form, requerido_acceso: e.target.checked })} />
            Requerido para que el estudiante tenga acceso
          </label>
          {error && <p className="text-sm text-club-red">{error}</p>}
          <button type="submit" disabled={saving} className="w-full bg-club-green hover:bg-club-green-light text-white font-semibold py-2.5 rounded-xl disabled:opacity-50">
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </form>
      </SimpleModal>
    </div>
  );
}
