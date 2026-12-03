import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { formatCOP } from '../../utils/fechas';

const VISTAS = {
  aprobada: { icono: '✅', titulo: '¡Pago aprobado!', color: 'text-club-green', texto: 'Tu pago fue recibido. El saldo ya se actualizó en tu panel.' },
  rechazada: { icono: '❌', titulo: 'Pago rechazado', color: 'text-club-red', texto: 'La pasarela no aprobó el pago. No se te cobró; puedes intentarlo de nuevo.' },
  anulada: { icono: '↩️', titulo: 'Pago anulado', color: 'text-neutral-600', texto: 'El pago fue anulado.' },
  error: { icono: '⚠️', titulo: 'No se pudo confirmar el pago', color: 'text-club-red', texto: 'Hubo un problema con el pago. Si te debitaron, comunícate con la escuela con tu referencia.' },
  pendiente: { icono: '⏳', titulo: 'Pago en proceso', color: 'text-club-amber', texto: 'Estamos esperando la confirmación de la pasarela. Esto puede tardar unos minutos.' }
};
const MAX_INTENTOS = 8;

// Pantalla a la que vuelve el usuario después del checkout. El estado NO se
// toma de la URL: se le pregunta al backend, que a su vez consulta a la pasarela.
export default function PagoResultado() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const referencia = params.get('ref');
  const idPasarela = params.get('id'); // Wompi agrega el id de su transacción

  const [tx, setTx] = useState(null);
  const [error, setError] = useState('');
  const [intentos, setIntentos] = useState(0);

  const consultar = useCallback(async () => {
    try {
      setTx(await api.confirmarPago(referencia, idPasarela));
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }, [referencia, idPasarela]);

  useEffect(() => { if (referencia) consultar(); }, [referencia, consultar]);

  // Si sigue "en proceso", se vuelve a consultar cada 4 s (hasta 8 veces).
  useEffect(() => {
    if (tx?.estado !== 'pendiente' || intentos >= MAX_INTENTOS) return;
    const t = setTimeout(() => { setIntentos((i) => i + 1); consultar(); }, 4000);
    return () => clearTimeout(t);
  }, [tx, intentos, consultar]);

  const vista = tx ? VISTAS[tx.estado] || VISTAS.pendiente : null;
  const destino = user?.rol === 'administrador' ? '/admin' : '/acudiente';

  return (
    <div className="min-h-screen bg-stone-100 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-lg border border-stone-200 w-full max-w-md p-8 text-center">
        {!referencia && <p className="text-club-red">Falta la referencia del pago.</p>}
        {error && <p className="text-club-red text-sm mb-4">{error}</p>}
        {!tx && referencia && !error && <p className="text-neutral-400">Verificando tu pago...</p>}

        {vista && (
          <>
            <p className="text-6xl mb-3">{vista.icono}</p>
            <h1 className={`text-2xl font-bold ${vista.color}`}>{vista.titulo}</h1>
            <p className="text-sm text-neutral-500 mt-2">{vista.texto}</p>

            <div className="bg-stone-50 rounded-xl p-4 mt-6 text-sm space-y-1 text-left">
              <div className="flex justify-between"><span className="text-neutral-500">Estudiante</span><span className="font-medium">{tx.estudiante_nombre}</span></div>
              <div className="flex justify-between"><span className="text-neutral-500">Concepto</span><span className="font-medium capitalize">{tx.tipo_pago}</span></div>
              <div className="flex justify-between"><span className="text-neutral-500">Monto</span><span className="font-medium">{formatCOP(tx.monto)}</span></div>
              <div className="flex justify-between"><span className="text-neutral-500">Referencia</span><span className="font-mono text-xs">{tx.referencia}</span></div>
            </div>

            {tx.estado === 'pendiente' && intentos >= MAX_INTENTOS && (
              <button onClick={() => { setIntentos(0); consultar(); }} className="mt-4 text-sm font-semibold text-club-green">Verificar de nuevo</button>
            )}
          </>
        )}

        <button onClick={() => navigate(destino)} className="mt-6 w-full bg-club-green hover:bg-club-green-light text-white font-semibold py-3 rounded-xl transition-colors">
          Volver a mi panel
        </button>
      </div>
    </div>
  );
}
