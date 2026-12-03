import { useState, useEffect } from 'react';
import { api } from '../../../services/api';
import SimpleModal from '../../../components/common/SimpleModal';
import { formatCOP, formatFecha } from '../../../utils/fechas';

const COLOR_PAGO = {
  pagado: 'bg-club-green-50 text-club-green',
  pendiente: 'bg-club-amber-50 text-club-amber',
  vencido: 'bg-club-red-50 text-club-red'
};
const input = 'w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none';
const cobroVacio = { estudiante_id: '', tipo_pago_id: '', monto: '', fecha_vencimiento: '' };

// Cartera: cada fila es una obligación de cobro con su saldo. El administrador
// puede crear cobros (ej. mensualidades), registrar pagos hechos por fuera de la
// plataforma (efectivo/consignación) y filtrar por estudiante.
export default function PagosTab() {
  const [pagos, setPagos] = useState([]);
  const [estudiantes, setEstudiantes] = useState([]);
  const [tipos, setTipos] = useState([]);
  const [filtro, setFiltro] = useState('');
  const [loading, setLoading] = useState(true);

  const [showCobro, setShowCobro] = useState(false);
  const [cobro, setCobro] = useState(cobroVacio);
  const [showManual, setShowManual] = useState(null); // pago al que se le registra un abono manual
  const [manual, setManual] = useState({ monto: '', metodo: 'efectivo' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const cargar = async () => {
    setLoading(true);
    const [p, e, t] = await Promise.all([api.getPagos(filtro), api.getEstudiantes(), api.getTiposPago()]);
    setPagos(p);
    setEstudiantes(e);
    setTipos(t);
    setLoading(false);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { cargar(); }, [filtro]);

  const crearCobro = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.createPago({
        estudiante_id: Number(cobro.estudiante_id), tipo_pago_id: Number(cobro.tipo_pago_id),
        monto: cobro.monto === '' ? undefined : Number(cobro.monto),
        fecha_vencimiento: cobro.fecha_vencimiento || undefined
      });
      setShowCobro(false);
      setCobro(cobroVacio);
      await cargar();
    } catch (err) {
      setError(err.message || 'No se pudo crear el cobro');
    } finally {
      setSaving(false);
    }
  };

  const abrirManual = (p) => {
    setShowManual(p);
    setManual({ monto: p.falta, metodo: 'efectivo' });
    setError('');
  };

  const registrarManual = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.registrarPagoManual(showManual.pago_id, { monto: Number(manual.monto), metodo: manual.metodo });
      setShowManual(null);
      await cargar();
    } catch (err) {
      setError(err.message || 'No se pudo registrar el pago');
    } finally {
      setSaving(false);
    }
  };

  const eliminar = async (p) => {
    if (!window.confirm(`¿Eliminar este cobro de ${formatCOP(p.monto)} (${p.tipo_pago}) de ${p.estudiante_nombre}? Se borra también su historial de pagos.`)) return;
    try {
      await api.deletePago(p.pago_id);
      await cargar();
    } catch (err) {
      alert(err.message || 'No se pudo eliminar');
    }
  };

  const tipoElegido = tipos.find((t) => String(t.tipo_pago_id) === String(cobro.tipo_pago_id));

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
        <h2 className="font-semibold text-lg">💳 Pagos y cartera</h2>
        <div className="flex items-center gap-3">
          <select value={filtro} onChange={(e) => setFiltro(e.target.value)} className="px-3 py-2 border border-stone-200 rounded-xl text-sm">
            <option value="">Todos los estudiantes</option>
            {estudiantes.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
          </select>
          <button onClick={() => { setShowCobro(true); setError(''); }} className="bg-club-green hover:bg-club-green-light text-white text-sm font-semibold px-4 py-2 rounded-xl">+ Nuevo cobro</button>
        </div>
      </div>
      <p className="text-xs text-neutral-400 mb-6">
        Cuando la inscripción y la matrícula quedan en $0 por pagar, la inscripción pasa a <strong>activa</strong> automáticamente (trigger de la base de datos).
        Un cobro vencido la suspende hasta que se pague.
      </p>

      {loading ? <p className="text-center text-neutral-400 py-8">Cargando...</p> : pagos.length === 0 ? (
        <p className="text-center text-neutral-400 py-8">No hay cobros registrados</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-neutral-400 border-b border-stone-100">
                <th className="pb-3 font-medium">Estudiante</th>
                <th className="pb-3 font-medium">Concepto</th>
                <th className="pb-3 font-medium">Valor</th>
                <th className="pb-3 font-medium">Pagado</th>
                <th className="pb-3 font-medium">Falta</th>
                <th className="pb-3 font-medium">Vence</th>
                <th className="pb-3 font-medium">Estado</th>
                <th className="pb-3 font-medium text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {pagos.map((p) => (
                <tr key={p.pago_id} className="border-b border-stone-50">
                  <td className="py-3 font-medium text-neutral-700">{p.estudiante_nombre}</td>
                  <td className="py-3 text-neutral-600 capitalize">{p.tipo_pago}</td>
                  <td className="py-3 text-neutral-600">{formatCOP(p.monto)}</td>
                  <td className="py-3 text-club-green">{formatCOP(p.pagado)}</td>
                  <td className="py-3 text-neutral-700 font-semibold">{formatCOP(p.falta)}</td>
                  <td className="py-3 text-neutral-500">{p.fecha_vencimiento ? formatFecha(p.fecha_vencimiento) : '—'}</td>
                  <td className="py-3"><span className={`text-xs font-bold px-3 py-1 rounded-full capitalize ${COLOR_PAGO[p.estado]}`}>{p.estado}</span></td>
                  <td className="py-3 text-right space-x-3 whitespace-nowrap">
                    {p.falta > 0 && <button onClick={() => abrirManual(p)} className="text-club-green hover:underline text-xs font-semibold">Registrar pago</button>}
                    <button onClick={() => eliminar(p)} className="text-club-red hover:underline text-xs font-semibold">Eliminar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <SimpleModal isOpen={showCobro} onClose={() => setShowCobro(false)} title="Nuevo cobro">
        <form onSubmit={crearCobro} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Estudiante</label>
            <select value={cobro.estudiante_id} onChange={(e) => setCobro({ ...cobro, estudiante_id: e.target.value })} className={input} required>
              <option value="">Selecciona...</option>
              {estudiantes.filter((e) => e.inscripcion_id).map((e) => <option key={e.id} value={e.id}>{e.nombre} — {e.nombre_grupo}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Concepto</label>
            <select value={cobro.tipo_pago_id} onChange={(e) => setCobro({ ...cobro, tipo_pago_id: e.target.value })} className={input} required>
              <option value="">Selecciona...</option>
              {tipos.map((t) => <option key={t.tipo_pago_id} value={t.tipo_pago_id}>{t.nombre} ({formatCOP(t.valor_base)})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Monto (COP)</label>
              <input type="number" min="1" value={cobro.monto} onChange={(e) => setCobro({ ...cobro, monto: e.target.value })} className={input} placeholder={tipoElegido ? String(tipoElegido.valor_base) : 'Valor base'} />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Fecha límite (opcional)</label>
              <input type="date" value={cobro.fecha_vencimiento} onChange={(e) => setCobro({ ...cobro, fecha_vencimiento: e.target.value })} className={input} />
            </div>
          </div>
          <p className="text-[11px] text-neutral-400">Si no indicas monto se usa el valor base del concepto. Si hay fecha límite y pasa sin pagarse, la inscripción se suspende.</p>
          {error && <p className="text-sm text-club-red">{error}</p>}
          <button type="submit" disabled={saving} className="w-full bg-club-green hover:bg-club-green-light text-white font-semibold py-2.5 rounded-xl disabled:opacity-50">{saving ? 'Guardando...' : 'Crear cobro'}</button>
        </form>
      </SimpleModal>

      <SimpleModal isOpen={Boolean(showManual)} onClose={() => setShowManual(null)} title="Registrar pago recibido">
        {showManual && (
          <form onSubmit={registrarManual} className="space-y-4">
            <p className="text-sm text-neutral-600"><strong>{showManual.estudiante_nombre}</strong> · <span className="capitalize">{showManual.tipo_pago}</span> · falta {formatCOP(showManual.falta)}</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">Monto recibido (COP)</label>
                <input type="number" min="1" max={showManual.falta} value={manual.monto} onChange={(e) => setManual({ ...manual, monto: e.target.value })} className={input} required />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">Medio</label>
                <select value={manual.metodo} onChange={(e) => setManual({ ...manual, metodo: e.target.value })} className={input}>
                  <option value="efectivo">Efectivo</option>
                  <option value="consignación">Consignación</option>
                  <option value="transferencia">Transferencia</option>
                </select>
              </div>
            </div>
            {error && <p className="text-sm text-club-red">{error}</p>}
            <button type="submit" disabled={saving} className="w-full bg-club-green hover:bg-club-green-light text-white font-semibold py-2.5 rounded-xl disabled:opacity-50">{saving ? 'Guardando...' : 'Registrar pago'}</button>
          </form>
        )}
      </SimpleModal>
    </div>
  );
}
