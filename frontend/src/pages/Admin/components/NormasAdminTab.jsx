import { useState, useEffect } from 'react';
import { api } from '../../../services/api';
import SimpleModal from '../../../components/common/SimpleModal';
import { CATEGORIAS, GRAVEDAD, TIPOS } from '../../../utils/sanciones';

const vacio = { codigo: '', categoria: 'privacidad', titulo: '', descripcion: '', gravedad: 'leve', sancion_sugerida: 'advertencia' };
const input = 'w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none';

// Reglamento de uso y política de privacidad: las normas que se pueden invocar al sancionar.
// Una norma que ya se aplicó no se borra (rompería la historia): se desactiva.
export default function NormasAdminTab() {
  const [normas, setNormas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editando, setEditando] = useState(null);
  const [form, setForm] = useState(vacio);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const cargar = async () => {
    setLoading(true);
    setNormas(await api.getNormasAdmin());
    setLoading(false);
  };
  useEffect(() => { cargar(); }, []);

  const abrir = (n) => {
    setEditando(n);
    setForm(n ? { codigo: n.codigo, categoria: n.categoria, titulo: n.titulo, descripcion: n.descripcion, gravedad: n.gravedad, sancion_sugerida: n.sancion_sugerida } : vacio);
    setError('');
    setModal(true);
  };

  const guardar = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (editando) await api.updateNorma(editando.norma_id, form);
      else await api.createNorma(form);
      setModal(false);
      await cargar();
    } catch (err) {
      setError(err.message || 'No se pudo guardar la norma');
    } finally {
      setSaving(false);
    }
  };

  const alternar = async (n) => {
    try {
      await api.updateNorma(n.norma_id, { activa: !n.activa });
      await cargar();
    } catch (err) {
      alert(err.message || 'No se pudo cambiar el estado');
    }
  };

  const eliminar = async (n) => {
    if (!window.confirm(`¿Eliminar la norma ${n.codigo}? Solo es posible si nunca se ha aplicado.`)) return;
    try {
      await api.deleteNorma(n.norma_id);
      await cargar();
    } catch (err) {
      alert(`${err.message}. Si ya se aplicó, desactívala en vez de eliminarla.`);
    }
  };

  const porCategoria = Object.keys(CATEGORIAS).map((c) => ({ c, lista: normas.filter((n) => n.categoria === c) })).filter((g) => g.lista.length);

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <p className="text-sm text-neutral-500 max-w-2xl">
          Estas son las normas que los usuarios aceptan al registrarse (versión de las políticas: 1.0) y que se invocan al sancionar. Se publican en la página <a href="/normas" target="_blank" rel="noreferrer" className="text-club-green underline">/normas</a>.
        </p>
        <button onClick={() => abrir(null)} className="bg-club-green hover:bg-club-green-light text-white text-sm font-semibold px-4 py-2 rounded-xl whitespace-nowrap">+ Nueva norma</button>
      </div>

      {loading ? <p className="text-center text-neutral-400 py-8">Cargando...</p> : porCategoria.map(({ c, lista }) => (
        <div key={c} className="mt-6">
          <h3 className="font-semibold text-neutral-700 mb-2">{CATEGORIAS[c].icono} {CATEGORIAS[c].label}</h3>
          <div className="space-y-2">
            {lista.map((n) => (
              <div key={n.norma_id} className={`p-4 rounded-xl border ${n.activa ? 'bg-stone-50 border-stone-100' : 'bg-stone-100/60 border-stone-200 opacity-70'}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex-1 min-w-[240px]">
                    <p className="font-semibold text-sm text-neutral-800"><span className="text-club-green mr-2">{n.codigo}</span>{n.titulo}</p>
                    <p className="text-xs text-neutral-500 mt-1">{n.descripcion}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className={`text-xs font-bold px-3 py-1 rounded-full ${GRAVEDAD[n.gravedad].color}`}>{GRAVEDAD[n.gravedad].label}</span>
                    <span className="text-[11px] text-neutral-400">Sugerida: {TIPOS[n.sancion_sugerida].label}</span>
                    <span className="text-[11px] text-neutral-400">Aplicada {n.veces_aplicada} {n.veces_aplicada === 1 ? 'vez' : 'veces'}</span>
                  </div>
                </div>
                <div className="mt-2 space-x-3 text-xs font-semibold">
                  <button onClick={() => abrir(n)} className="text-club-green hover:underline">Editar</button>
                  <button onClick={() => alternar(n)} className="text-neutral-500 hover:underline">{n.activa ? 'Desactivar' : 'Activar'}</button>
                  <button onClick={() => eliminar(n)} className="text-club-red hover:underline">Eliminar</button>
                  {!n.activa && <span className="text-neutral-400">· Desactivada (no se puede aplicar)</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}

      <SimpleModal isOpen={modal} onClose={() => setModal(false)} title={editando ? `Editar norma ${editando.codigo}` : 'Nueva norma'} wide>
        <form onSubmit={guardar} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Código</label>
              <input type="text" value={form.codigo} onChange={(e) => setForm({ ...form, codigo: e.target.value.toUpperCase() })} className={input} placeholder="N-13" required />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-neutral-500 mb-1">Categoría</label>
              <select value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} className={input}>
                {Object.entries(CATEGORIAS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Título</label>
            <input type="text" value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} className={input} required />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Descripción de la conducta (mínimo 30 caracteres)</label>
            <textarea value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} rows={4} className={input} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Gravedad</label>
              <select value={form.gravedad} onChange={(e) => setForm({ ...form, gravedad: e.target.value })} className={input}>
                {Object.entries(GRAVEDAD).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Medida sugerida</label>
              <select value={form.sancion_sugerida} onChange={(e) => setForm({ ...form, sancion_sugerida: e.target.value })} className={input}>
                {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
          </div>
          {error && <p className="text-sm text-club-red">{error}</p>}
          <button type="submit" disabled={saving} className="w-full bg-club-green hover:bg-club-green-light text-white font-semibold py-2.5 rounded-xl disabled:opacity-50">{saving ? 'Guardando...' : 'Guardar norma'}</button>
        </form>
      </SimpleModal>
    </div>
  );
}
