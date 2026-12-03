import { useState } from 'react';
import { api } from '../../../services/api';
import { formatCOP, formatFecha } from '../../../utils/fechas';

const ESTADO_PAGO = {
  pagado: { label: 'Pagado', color: 'bg-club-green-50 text-club-green' },
  pendiente: { label: 'Pendiente', color: 'bg-club-amber-50 text-club-amber' },
  vencido: { label: 'Vencido', color: 'bg-club-red-50 text-club-red' }
};
const ESTADO_TX = {
  aprobada: { label: 'Aprobada', color: 'text-club-green' },
  rechazada: { label: 'Rechazada', color: 'text-club-red' },
  pendiente: { label: 'En proceso', color: 'text-club-amber' },
  anulada: { label: 'Anulada', color: 'text-neutral-400' },
  error: { label: 'Error', color: 'text-club-red' }
};
const NOMBRE_TIPO = { inscripcion: 'Inscripción', matricula: 'Matrícula', mensualidad: 'Mensualidad', uniforme: 'Uniforme' };
const nombreTipo = (t) => NOMBRE_TIPO[t] || t.charAt(0).toUpperCase() + t.slice(1);

// Pagos del hijo seleccionado: cada obligación muestra cuánto se debe, cuánto
// se ha pagado y cuánto falta, y permite pagar el total o hacer un abono.
export default function PagosHijo({ hijo, pagos, loading, error }) {
  const [montos, setMontos] = useState({});
  const [abierto, setAbierto] = useState(null);
  const [procesando, setProcesando] = useState(null);
  const [errores, setErrores] = useState({});

  const vigentes = pagos.filter((p) => p.inscripcion_id === hijo.inscripcion_id);
  const resumen = hijo.resumen_pagos || { total: 0, pagado: 0, falta: 0 };

  const bloqueoPrevio = (p) => p.requerido_acceso
    ? vigentes.find((q) => q.requerido_acceso && q.orden < p.orden && q.falta > 0)
    : null;

  const pagar = async (p) => {
    const monto = Number(montos[p.pago_id] ?? p.falta);
    setErrores((e) => ({ ...e, [p.pago_id]: '' }));
    setProcesando(p.pago_id);
    try {
      const checkout = await api.crearCheckout(p.pago_id, monto);
      window.location.assign(checkout.checkout_url); // pasarela (Wompi o la simulada)
    } catch (err) {
      setErrores((e) => ({ ...e, [p.pago_id]: err.message || 'No se pudo iniciar el pago' }));
      setProcesando(null);
    }
  };

  if (loading) return <p className="text-center text-neutral-400 py-8">Cargando pagos...</p>;
  if (error) return <p className="text-center text-club-red py-8">{error}</p>;

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
        <h2 className="font-semibold text-lg mb-1">💳 Pagos de {hijo.estudiante_nombre}</h2>
        <p className="text-xs text-neutral-400 mb-4">
          Puedes pagar el valor completo o hacer abonos. El acceso de {hijo.estudiante_nombre.split(' ')[0]} se
          habilita automáticamente cuando la inscripción y la matrícula queden en $0 por pagar.
        </p>
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-stone-50 rounded-xl p-3 text-center"><p className="text-xs text-neutral-400">Total</p><p className="font-bold text-neutral-800">{formatCOP(resumen.total)}</p></div>
          <div className="bg-club-green-50 rounded-xl p-3 text-center"><p className="text-xs text-neutral-400">Pagado</p><p className="font-bold text-club-green">{formatCOP(resumen.pagado)}</p></div>
          <div className="bg-club-amber-50 rounded-xl p-3 text-center"><p className="text-xs text-neutral-400">Falta</p><p className="font-bold text-club-amber">{formatCOP(resumen.falta)}</p></div>
        </div>
      </div>

      {vigentes.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 shadow-sm border border-stone-100 text-center text-neutral-400">No hay cobros registrados para esta inscripción</div>
      ) : (
        vigentes.map((p) => {
          const previo = bloqueoPrevio(p);
          const cfg = ESTADO_PAGO[p.estado] || ESTADO_PAGO.pendiente;
          const porcentaje = p.monto > 0 ? Math.min(Math.round((p.pagado / p.monto) * 100), 100) : 0;
          const monto = montos[p.pago_id] ?? p.falta;
          return (
            <div key={p.pago_id} className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div>
                  <h3 className="font-semibold text-neutral-800">{nombreTipo(p.tipo_pago)}</h3>
                  {p.fecha_vencimiento && <p className="text-xs text-neutral-400">Vence: {formatFecha(p.fecha_vencimiento)}</p>}
                </div>
                <span className={`text-xs font-bold px-3 py-1 rounded-full ${cfg.color}`}>{cfg.label}</span>
              </div>

              <div className="flex justify-between text-sm mb-1">
                <span className="text-neutral-500">Pagado {formatCOP(p.pagado)} de {formatCOP(p.monto)}</span>
                <span className="font-semibold text-neutral-700">Falta {formatCOP(p.falta)}</span>
              </div>
              <div className="h-2.5 bg-stone-100 rounded-full overflow-hidden mb-4">
                <div className="h-full bg-club-green rounded-full transition-all" style={{ width: `${porcentaje}%` }} />
              </div>

              {p.falta > 0 && (
                previo ? (
                  <p className="text-sm text-neutral-500 bg-stone-50 rounded-xl p-3">
                    🔒 Primero debes completar el pago de la {previo.tipo_pago === 'inscripcion' ? 'inscripción' : previo.tipo_pago}.
                  </p>
                ) : (
                  <div>
                    <div className="flex flex-wrap items-end gap-3">
                      <div className="flex-1 min-w-[160px]">
                        <label className="block text-xs font-medium text-neutral-500 mb-1">Monto a pagar (COP)</label>
                        <input
                          type="number" min="1" max={p.falta} step="1000" value={monto}
                          onChange={(e) => setMontos({ ...montos, [p.pago_id]: e.target.value })}
                          className="w-full px-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-club-green outline-none"
                        />
                      </div>
                      <button
                        onClick={() => setMontos({ ...montos, [p.pago_id]: p.falta })}
                        className="px-3 py-2.5 text-xs font-semibold text-club-green border border-club-green/30 rounded-xl hover:bg-club-green-50"
                      >
                        Pagar el total
                      </button>
                      <button
                        onClick={() => pagar(p)}
                        disabled={procesando === p.pago_id}
                        className="bg-club-green hover:bg-club-green-light text-white font-semibold px-5 py-2.5 rounded-xl transition-colors disabled:opacity-50"
                      >
                        {procesando === p.pago_id ? 'Redirigiendo...' : `Pagar ${formatCOP(monto)}`}
                      </button>
                    </div>
                    {Number(monto) < p.falta && Number(monto) > 0 && (
                      <p className="text-xs text-neutral-400 mt-2">Es un abono: después de este pago aún faltarán {formatCOP(p.falta - Number(monto))}.</p>
                    )}
                    {errores[p.pago_id] && <p className="text-sm text-club-red mt-2">{errores[p.pago_id]}</p>}
                  </div>
                )
              )}

              {p.transacciones.length > 0 && (
                <div className="mt-4">
                  <button onClick={() => setAbierto(abierto === p.pago_id ? null : p.pago_id)} className="text-xs font-semibold text-neutral-500 hover:text-neutral-800">
                    {abierto === p.pago_id ? '▾' : '▸'} Historial de pagos ({p.transacciones.length})
                  </button>
                  {abierto === p.pago_id && (
                    <div className="mt-2 divide-y divide-stone-100 border border-stone-100 rounded-xl">
                      {p.transacciones.map((t) => (
                        <div key={t.transaccion_id} className="flex items-center justify-between px-3 py-2 text-sm">
                          <div>
                            <p className="font-medium text-neutral-700">{formatCOP(t.monto)}</p>
                            <p className="text-[11px] text-neutral-400">{formatFecha(t.created_at)} · {t.pagado_por || '—'}{t.metodo ? ` · ${t.metodo}` : ''}</p>
                          </div>
                          <span className={`text-xs font-bold ${ESTADO_TX[t.estado]?.color || ''}`}>{ESTADO_TX[t.estado]?.label || t.estado}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
