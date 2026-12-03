import { formatCOP } from '../../../utils/fechas';

const TITULOS = {
  MORA: 'Acceso suspendido por pagos vencidos',
  RETIRADA: 'Inscripción retirada',
  FINALIZADA: 'Ciclo finalizado',
  SIN_INSCRIPCION: 'Sin inscripción'
};

// Se muestra en lugar de las notas/asistencia/horario cuando el hijo todavía
// no tiene el acceso habilitado. El backend también lo bloquea: esto solo
// explica el motivo y lleva al usuario a resolverlo.
export default function AccesoBloqueado({ hijo, onIrAPagos }) {
  const acceso = hijo.acceso || {};
  const titulo = TITULOS[acceso.situacion] || 'Acceso pendiente de pago';
  const puedePagar = !['RETIRADA', 'FINALIZADA', 'SIN_INSCRIPCION'].includes(acceso.situacion);
  const resumen = hijo.resumen_pagos;

  return (
    <div className="bg-white rounded-2xl p-8 shadow-sm border border-stone-100 text-center">
      <p className="text-5xl mb-3">🔒</p>
      <h3 className="font-semibold text-lg text-neutral-800">{titulo}</h3>
      <p className="text-sm text-neutral-600 mt-2 max-w-md mx-auto">
        <span className="font-semibold">{hijo.estudiante_nombre}:</span> {acceso.mensaje}
      </p>

      {resumen && resumen.total > 0 && (
        <div className="grid grid-cols-3 gap-3 max-w-md mx-auto mt-6">
          <div className="bg-stone-50 rounded-xl p-3"><p className="text-xs text-neutral-400">Total</p><p className="font-bold text-neutral-800">{formatCOP(resumen.total)}</p></div>
          <div className="bg-club-green-50 rounded-xl p-3"><p className="text-xs text-neutral-400">Pagado</p><p className="font-bold text-club-green">{formatCOP(resumen.pagado)}</p></div>
          <div className="bg-club-amber-50 rounded-xl p-3"><p className="text-xs text-neutral-400">Falta</p><p className="font-bold text-club-amber">{formatCOP(resumen.falta)}</p></div>
        </div>
      )}

      {puedePagar && (
        <button
          onClick={onIrAPagos}
          className="mt-6 bg-club-green hover:bg-club-green-light text-white font-semibold px-6 py-2.5 rounded-xl transition-colors"
        >
          💳 Ir a pagar
        </button>
      )}
    </div>
  );
}
