import { useState, useEffect } from 'react';
import { api } from '../../../services/api';
import SimpleModal from '../../../components/common/SimpleModal';

const emptyForm = { titulo: '', foto: '', cuerpo: '', categoria: '', fecha_fin: '', recursos: '' };

const esVencida = (n) => Boolean(n.fecha_fin) && new Date(n.fecha_fin) < new Date();

export default function NoticiasTab() {
  const [noticias, setNoticias] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const cargar = async () => {
    setLoading(true);
    setNoticias(await api.getNoticias());
    setLoading(false);
  };

  useEffect(() => { cargar(); }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setError('');
    setShowModal(true);
  };

  const openEdit = (n) => {
    setEditing(n);
    setForm({
      titulo: n.titulo, foto: n.foto || '', cuerpo: n.cuerpo, categoria: n.categoria || '',
      fecha_fin: n.fecha_fin ? String(n.fecha_fin).slice(0, 10) : '',
      recursos: (n.recursos || []).join('\n')
    });
    setError('');
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload = {
        ...form,
        fecha_fin: form.fecha_fin ? `${form.fecha_fin} 23:59:59` : null,
        recursos: form.recursos.split('\n').map((u) => u.trim()).filter(Boolean)
      };
      if (editing) await api.updateNoticia(editing.id, payload);
      else await api.createNoticia(payload);
      setShowModal(false);
      await cargar();
    } catch (err) {
      setError(err.message || 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('¿Eliminar esta noticia?')) return;
    try {
      await api.deleteNoticia(id);
      await cargar();
    } catch (err) {
      alert(err.message || 'No se pudo eliminar');
    }
  };

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
      <div className="flex items-center justify-between mb-6">
        <h2 className="font-semibold text-lg">📰 Noticias</h2>
        <button onClick={openCreate} className="bg-club-green hover:bg-club-green-light text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors">+ Publicar</button>
      </div>

      {loading ? (
        <p className="text-center text-neutral-400 py-8">Cargando...</p>
      ) : noticias.length === 0 ? (
        <p className="text-center text-neutral-400 py-8">No hay noticias publicadas</p>
      ) : (
        <div className="space-y-3">
          {noticias.map((n) => (
            <div key={n.id} className="flex items-start justify-between p-4 bg-stone-50 rounded-xl gap-4">
              <div className="flex gap-3 flex-1">
                {n.foto && <img src={n.foto} alt="" className="w-16 h-16 rounded-lg object-cover flex-shrink-0" />}
                <div>
                  <p className="font-semibold text-sm">{n.titulo}</p>
                  <p className="text-xs text-neutral-500 line-clamp-2">{n.cuerpo}</p>
                  <p className="text-[11px] text-neutral-400 mt-1">
                    {n.categoria && <span className="mr-2">🏷️ {n.categoria}</span>}
                    {new Date(n.fecha_publicacion).toLocaleDateString('es-CO')} · {n.autor_nombre}
                    {n.fecha_fin && <span className={`ml-2 font-semibold ${esVencida(n) ? 'text-club-red' : 'text-club-amber'}`}>{esVencida(n) ? '⏹ Vencida' : `⏳ Vigente hasta ${String(n.fecha_fin).slice(0, 10)}`}</span>}
                    {n.recursos?.length > 0 && <span className="ml-2">📎 {n.recursos.length}</span>}
                  </p>
                </div>
              </div>
              <div className="flex flex-col gap-1 flex-shrink-0">
                <button onClick={() => openEdit(n)} className="text-club-green hover:underline text-xs font-semibold">Editar</button>
                <button onClick={() => handleDelete(n.id)} className="text-club-red hover:underline text-xs font-semibold">Eliminar</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <SimpleModal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Editar noticia' : 'Publicar noticia'} wide>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Título</label>
            <input type="text" value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">URL de la foto (opcional)</label>
              <input type="text" value={form.foto} onChange={(e) => setForm({ ...form, foto: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" placeholder="https://..." />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Categoría (opcional)</label>
              <input type="text" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" placeholder="Ej: Deportivo" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Visible hasta (opcional)</label>
              <input type="date" value={form.fecha_fin} onChange={(e) => setForm({ ...form, fecha_fin: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" />
            </div>
            <p className="text-[11px] text-neutral-400 self-end pb-2">Después de esa fecha la noticia deja de mostrarse al público.</p>
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Contenido</label>
            <textarea value={form.cuerpo} onChange={(e) => setForm({ ...form, cuerpo: e.target.value })} rows={6} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" required />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Archivos adjuntos (una URL por línea, opcional)</label>
            <textarea value={form.recursos} onChange={(e) => setForm({ ...form, recursos: e.target.value })} rows={2} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" placeholder="https://..." />
          </div>
          {error && <p className="text-sm text-club-red">{error}</p>}
          <button type="submit" disabled={saving} className="w-full bg-club-green hover:bg-club-green-light text-white font-semibold py-2.5 rounded-xl transition-colors disabled:opacity-50">
            {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Publicar'}
          </button>
        </form>
      </SimpleModal>
    </div>
  );
}
