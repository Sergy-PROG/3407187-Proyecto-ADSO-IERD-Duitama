import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../services/api';
import { formatCOP } from '../../utils/fechas';

// Pasarela SIMULADA (PASARELA_MODO=simulado): reemplaza al checkout de Wompi en
// desarrollo y demostraciones. NO se cobra dinero real; solo permite aprobar o
// rechazar el pago para probar todo el flujo (abonos, saldo, activación).
export default function PagoSimulado() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const referencia = params.get('ref');

  const [tx, setTx] = useState(null);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!referencia) return;
    api.getTransaccion(referencia).then(setTx).catch((e) => setError(e.message));
  }, [referencia]);

  const resolver = async (resultado) => {
    setEnviando(true);
    try {
      await api.simularPago(referencia, resultado);
      navigate(`/pago/resultado?ref=${encodeURIComponent(referencia)}`);
    } catch (e) {
      setError(e.message);
      setEnviando(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-100 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-lg border border-stone-200 w-full max-w-md overflow-hidden">
        <div className="bg-amber-100 text-amber-800 text-xs font-semibold text-center py-2 px-4">
          🧪 MODO SIMULADO — no se cobra dinero real
        </div>
        <div className="p-8">
          <h1 className="text-xl font-bold text-neutral-800 mb-1">Pasarela de pagos</h1>
          <p className="text-sm text-neutral-500 mb-6">Confirma el resultado del pago de prueba.</p>

          {!referencia && <p className="text-club-red">Falta la referencia del pago.</p>}
          {error && <p className="text-club-red text-sm mb-4">{error}</p>}

          {tx && (
            <>
              <div className="bg-stone-50 rounded-xl p-4 space-y-2 text-sm mb-6">
                <div className="flex justify-between"><span className="text-neutral-500">Estudiante</span><span className="font-medium">{tx.estudiante_nombre}</span></div>
                <div className="flex justify-between"><span className="text-neutral-500">Concepto</span><span className="font-medium capitalize">{tx.tipo_pago}</span></div>
                <div className="flex justify-between border-t border-stone-200 pt-2"><span className="text-neutral-500">Total a pagar</span><span className="text-lg font-extrabold text-club-green">{formatCOP(tx.monto)}</span></div>
              </div>

              {tx.estado === 'pendiente' ? (
                <div className="space-y-3">
                  <button disabled={enviando} onClick={() => resolver('aprobada')} className="w-full bg-club-green hover:bg-club-green-light text-white font-semibold py-3 rounded-xl transition-colors disabled:opacity-50">
                    ✅ Aprobar pago
                  </button>
                  <button disabled={enviando} onClick={() => resolver('rechazada')} className="w-full bg-club-red-50 hover:bg-red-100 text-club-red font-semibold py-3 rounded-xl transition-colors disabled:opacity-50">
                    ❌ Rechazar pago
                  </button>
                  <button disabled={enviando} onClick={() => navigate('/acudiente')} className="w-full text-sm text-neutral-400 hover:text-neutral-600 py-2">
                    Cancelar y volver
                  </button>
                </div>
              ) : (
                <div className="text-center">
                  <p className="text-sm text-neutral-500 mb-3">Esta transacción ya fue procesada ({tx.estado}).</p>
                  <button onClick={() => navigate('/acudiente')} className="text-club-green font-semibold">Volver al panel</button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
