import { useState, useEffect } from 'react';
import { api } from '../../../services/api';
import SimpleModal from '../../../components/common/SimpleModal';

const emptyForm = { nombre: '', email: '', password: '', telefono: '', sexo: '', eps: '', arl: '' };

const ROL_LABELS = {
  administrador: { label: 'Administrador', className: 'bg-club-green-50 text-club-green' },
  profesor: { label: 'Profesor', className: 'bg-club-orange-50 text-club-orange' },
  estudiante: { label: 'Estudiante', className: 'bg-blue-50 text-blue-600' },
  acudiente: { label: 'Acudiente', className: 'bg-purple-50 text-purple-600' }
};

export default function UsuariosTab() {
  const [usuarios, setUsuarios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filtroRol, setFiltroRol] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const cargar = async () => {
    setLoading(true);
    setUsuarios(await api.getUsuarios());
    setLoading(false);
  };

  useEffect(() => { cargar(); }, []);

  const openCreate = () => {
    setForm(emptyForm);
    setError('');
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.createAdministrador(form);
      setShowModal(false);
      await cargar();
    } catch (err) {
      setError(err.message || 'No se pudo crear');
    } finally {
      setSaving(false);
    }
  };

  const usuariosFiltrados = filtroRol ? usuarios.filter((u) => u.rol === filtroRol) : usuarios;

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
      <div className="flex items-center justify-between mb-6">
        <h2 className="font-semibold text-lg">👥 Usuarios</h2>
        <div className="flex items-center gap-3">
          <select value={filtroRol} onChange={(e) => setFiltroRol(e.target.value)} className="text-sm border border-stone-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-club-green outline-none">
            <option value="">Todos los roles</option>
            <option value="administrador">Administrador</option>
            <option value="profesor">Profesor</option>
            <option value="estudiante">Estudiante</option>
            <option value="acudiente">Acudiente</option>
          </select>
          <button onClick={openCreate} className="bg-club-green hover:bg-club-green-light text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors">+ Nuevo administrador</button>
        </div>
      </div>

      {loading ? (
        <p className="text-center text-neutral-400 py-8">Cargando...</p>
      ) : usuariosFiltrados.length === 0 ? (
        <p className="text-center text-neutral-400 py-8">No hay usuarios para este filtro</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-neutral-400 border-b border-stone-100">
              <th className="pb-3 font-medium">Nombre</th>
              <th className="pb-3 font-medium">Correo</th>
              <th className="pb-3 font-medium">Rol</th>
              <th className="pb-3 font-medium">Registrado</th>
            </tr>
          </thead>
          <tbody>
            {usuariosFiltrados.map((u) => (
              <tr key={u.id} className="border-b border-stone-50 last:border-0">
                <td className="py-3 font-medium text-neutral-700">{u.nombre}</td>
                <td className="py-3 text-neutral-500">{u.email}</td>
                <td className="py-3">
                  <span className={`text-xs font-bold px-3 py-1 rounded-full ${ROL_LABELS[u.rol]?.className || 'bg-stone-100 text-stone-400'}`}>
                    {ROL_LABELS[u.rol]?.label || u.rol}
                  </span>
                </td>
                <td className="py-3 text-neutral-400 text-xs">{new Date(u.fecha_registro).toLocaleDateString('es-CO')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <SimpleModal isOpen={showModal} onClose={() => setShowModal(false)} title="Nuevo administrador">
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
          {error && <p className="text-sm text-club-red">{error}</p>}
          <button type="submit" disabled={saving} className="w-full bg-club-green hover:bg-club-green-light text-white font-semibold py-2.5 rounded-xl transition-colors disabled:opacity-50">
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </form>
      </SimpleModal>
    </div>
  );
}
