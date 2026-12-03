import { useState, useEffect } from 'react';
import { api } from '../../../services/api';
import SimpleModal from '../../../components/common/SimpleModal';

const emptyForm = { nombre: '', email: '', password: '', telefono: '', sexo: '', eps: '', arl: '', especialidadIds: [] };

export default function ProfesoresTab() {
  const [profesores, setProfesores] = useState([]);
  const [especialidades, setEspecialidades] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const cargar = async () => {
    setLoading(true);
    const [p, e] = await Promise.all([api.getProfesores(), api.getEspecialidades()]);
    setProfesores(p);
    setEspecialidades(e);
    setLoading(false);
  };

  useEffect(() => { cargar(); }, []);

  const openCreate = () => {
    setForm(emptyForm);
    setError('');
    setShowModal(true);
  };

  const toggleEspecialidad = (id) => {
    setForm((prev) => ({
      ...prev,
      especialidadIds: prev.especialidadIds.includes(id)
        ? prev.especialidadIds.filter((x) => x !== id)
        : [...prev.especialidadIds, id]
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.createProfesor(form);
      setShowModal(false);
      await cargar();
    } catch (err) {
      setError(err.message || 'No se pudo crear');
    } finally {
      setSaving(false);
    }
  };

  const toggleEstado = async (profesor) => {
    const nuevoEstado = profesor.estado === 'activo' ? 'inactivo' : 'activo';
    try {
      await api.updateProfesor(profesor.id, { estado: nuevoEstado });
      await cargar();
    } catch (err) {
      // RN-004: no se puede inactivar con cursos asignados — el mensaje ya viene del trigger
      alert(err.message || 'No se pudo cambiar el estado');
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('¿Eliminar este profesor? Sus cursos quedarán sin profesor asignado.')) return;
    try {
      await api.deleteProfesor(id);
      await cargar();
    } catch (err) {
      alert(err.message || 'No se pudo eliminar');
    }
  };

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
      <div className="flex items-center justify-between mb-6">
        <h2 className="font-semibold text-lg">👨‍🏫 Profesores</h2>
        <button onClick={openCreate} className="bg-club-green hover:bg-club-green-light text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors">+ Nuevo</button>
      </div>

      {loading ? (
        <p className="text-center text-neutral-400 py-8">Cargando...</p>
      ) : profesores.length === 0 ? (
        <p className="text-center text-neutral-400 py-8">No hay profesores registrados</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-neutral-400 border-b border-stone-100">
              <th className="pb-3 font-medium">Nombre</th>
              <th className="pb-3 font-medium">Correo</th>
              <th className="pb-3 font-medium">Especialidades</th>
              <th className="pb-3 font-medium">Estado</th>
              <th className="pb-3 font-medium text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {profesores.map((p) => (
              <tr key={p.id} className="border-b border-stone-50 last:border-0">
                <td className="py-3 font-medium text-neutral-700">{p.nombre}</td>
                <td className="py-3 text-neutral-500">{p.email}</td>
                <td className="py-3 text-neutral-500">{p.especialidades || '—'}</td>
                <td className="py-3">
                  <button onClick={() => toggleEstado(p)} className={`text-xs font-bold px-3 py-1 rounded-full ${p.estado === 'activo' ? 'bg-club-green-50 text-club-green' : 'bg-stone-100 text-stone-400'}`}>
                    {p.estado}
                  </button>
                </td>
                <td className="py-3 text-right">
                  <button onClick={() => handleDelete(p.id)} className="text-club-red hover:underline text-xs font-semibold">Eliminar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <SimpleModal isOpen={showModal} onClose={() => setShowModal(false)} title="Nuevo profesor">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Nombre completo</label>
            <input type="text" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" required />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Correo</label>
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" required />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Contraseña inicial</label>
            <input type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Sexo</label>
              <select value={form.sexo} onChange={(e) => setForm({ ...form, sexo: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" required>
                <option value="">Selecciona...</option>
                <option value="masculino">Masculino</option>
                <option value="femenino">Femenino</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Teléfono</label>
              <input type="tel" value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">EPS (opcional)</label>
              <input type="text" value={form.eps} onChange={(e) => setForm({ ...form, eps: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">ARL (opcional)</label>
              <input type="text" value={form.arl} onChange={(e) => setForm({ ...form, arl: e.target.value })} className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-2">Especialidades que dicta</label>
            <div className="flex flex-wrap gap-2">
              {especialidades.map((esp) => (
                <button
                  type="button" key={esp.especialidad_id} onClick={() => toggleEspecialidad(esp.especialidad_id)}
                  className={`text-xs font-medium px-3 py-1.5 rounded-full border transition-colors ${form.especialidadIds.includes(esp.especialidad_id) ? 'bg-club-green text-white border-club-green' : 'bg-stone-50 border-stone-200 text-neutral-600'}`}
                >
                  {esp.nombre}
                </button>
              ))}
              {especialidades.length === 0 && <p className="text-xs text-neutral-400">No hay especialidades en el catálogo todavía.</p>}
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
