import { useState, useEffect } from 'react';
import { api } from '../../../services/api';
import SimpleModal from '../../../components/common/SimpleModal';
import { calcularEdad, formatCOP, hoyISO } from '../../../utils/fechas';

const vacio = { nombre: '', documento: '', sexo: '', cumpleanos: '', eps: '', curso_id: '', acepta_tratamiento_datos: false };
const input = 'w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none';
const NOMBRE_COBRO = { inscripcion: 'Inscripción', matricula: 'Matrícula' };

// Botón "+": registra a un hijo. Al guardar, queda PENDIENTE y se generan sus
// cobros (inscripción y matrícula); el acceso se habilita cuando se paguen.
export default function AgregarHijoModal({ isOpen, onClose, onCreado }) {
  const [form, setForm] = useState(vacio);
  const [cursos, setCursos] = useState([]);
  const [cobros, setCobros] = useState([]);
  const [cargandoCursos, setCargandoCursos] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const edad = calcularEdad(form.cumpleanos);
  const edadValida = edad !== null && edad >= 0 && edad <= 100;

  useEffect(() => {
    if (!isOpen) return;
    api.getTiposPago().then((tipos) => setCobros(tipos.filter((t) => t.requerido_acceso && Number(t.valor_base) > 0)));
  }, [isOpen]);

  // Los cursos ofrecidos dependen de la edad (cada categoría tiene un rango).
  useEffect(() => {
    if (!isOpen || !edadValida) return;
    let vigente = true;
    setCargandoCursos(true);
    api.getCursosDisponibles(edad)
      .then((lista) => { if (vigente) setCursos(lista); })
      .catch(() => { if (vigente) setCursos([]); })
      .finally(() => { if (vigente) setCargandoCursos(false); });
    return () => { vigente = false; };
  }, [isOpen, edad, edadValida]);

  const cerrar = () => {
    setForm(vacio);
    setCursos([]);
    setError('');
    onClose();
  };

  const cambiar = (campo) => (e) => setForm({ ...form, [campo]: e.target.value, ...(campo === 'cumpleanos' ? { curso_id: '' } : {}) });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const hijo = await api.agregarHijo({ ...form, curso_id: Number(form.curso_id) });
      setForm(vacio);
      setCursos([]);
      onCreado(hijo);
    } catch (err) {
      setError(err.message || 'No se pudo registrar al hijo');
    } finally {
      setSaving(false);
    }
  };

  const total = cobros.reduce((s, c) => s + Number(c.valor_base), 0);

  return (
    <SimpleModal isOpen={isOpen} onClose={cerrar} title="➕ Registrar un hijo">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-neutral-500 mb-1">Nombre completo</label>
          <input type="text" value={form.nombre} onChange={cambiar('nombre')} className={input} required />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Documento</label>
            <input type="text" value={form.documento} onChange={cambiar('documento')} className={input} placeholder="TI / RC" required />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Sexo</label>
            <select value={form.sexo} onChange={cambiar('sexo')} className={input} required>
              <option value="">Selecciona...</option>
              <option value="masculino">Masculino</option>
              <option value="femenino">Femenino</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Fecha de nacimiento</label>
            <input type="date" value={form.cumpleanos} max={hoyISO()} onChange={cambiar('cumpleanos')} className={input} required />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">EPS (opcional)</label>
            <input type="text" value={form.eps} onChange={cambiar('eps')} className={input} />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-neutral-500 mb-1">
            Curso {edadValida && <span className="text-neutral-400">(según su edad: {edad} años)</span>}
          </label>
          <select value={form.curso_id} onChange={cambiar('curso_id')} className={input} required disabled={!edadValida || cargandoCursos}>
            <option value="">
              {!edadValida ? 'Primero indica la fecha de nacimiento' : cargandoCursos ? 'Cargando cursos...' : cursos.length ? 'Selecciona un curso...' : 'No hay cursos para esa edad'}
            </option>
            {cursos.map((c) => (
              <option key={c.curso_id} value={c.curso_id} disabled={c.cupos_libres === 0}>
                {c.categoria_nombre} · Grupo {c.nombre_grupo} — {c.cupos_libres === 0 ? 'sin cupos' : `${c.cupos_libres} cupos`}
              </option>
            ))}
          </select>
        </div>

        {cobros.length > 0 && (
          <div className="bg-club-amber-50 border border-club-amber/30 rounded-xl p-3 text-sm">
            <p className="font-semibold text-neutral-700 mb-1">💳 Para habilitar el acceso deberás pagar:</p>
            <ul className="text-neutral-600 space-y-0.5">
              {cobros.map((c) => (
                <li key={c.tipo_pago_id} className="flex justify-between">
                  <span>{NOMBRE_COBRO[c.nombre] || c.nombre}</span><span>{formatCOP(c.valor_base)}</span>
                </li>
              ))}
              <li className="flex justify-between font-bold border-t border-club-amber/30 pt-1 mt-1">
                <span>Total</span><span>{formatCOP(total)}</span>
              </li>
            </ul>
            <p className="text-[11px] text-neutral-500 mt-2">Podrás pagar completo o hacer abonos desde la pestaña Pagos.</p>
          </div>
        )}

        <label className="flex items-start gap-2 text-xs text-neutral-600 bg-stone-50 rounded-xl p-3">
          <input type="checkbox" checked={form.acepta_tratamiento_datos} onChange={(e) => setForm({ ...form, acepta_tratamiento_datos: e.target.checked })} className="mt-0.5" required />
          <span>Como representante legal, <strong>autorizo el tratamiento de los datos personales de mi hijo/a</strong> (menor de edad) según la <a href="/normas" target="_blank" rel="noopener noreferrer" className="text-club-green underline">política de privacidad y las normas de uso</a>.</span>
        </label>

        {error && <p className="text-sm text-club-red">{error}</p>}
        <button type="submit" disabled={saving} className="w-full bg-club-green hover:bg-club-green-light text-white font-semibold py-2.5 rounded-xl transition-colors disabled:opacity-50">
          {saving ? 'Registrando...' : 'Registrar hijo'}
        </button>
      </form>
    </SimpleModal>
  );
}
