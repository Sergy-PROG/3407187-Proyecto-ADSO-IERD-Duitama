import { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../services/api';

const REDIRECCION_MS = 4000;
const campo = 'w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/20 focus:ring-2 focus:ring-club-green outline-none';

// Pantalla a la que lleva el enlace del correo de "olvidé mi contraseña":
//   /restablecer-contrasena?token=...&email=...
// El usuario elige su nueva contraseña; al terminar se le redirige al login.
export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') || '';
  const email = params.get('email') || '';
  const enlaceCompleto = /^[a-f0-9]{64}$/i.test(token) && email.includes('@');

  const [nueva, setNueva] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [verClave, setVerClave] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hecho, setHecho] = useState(false);

  const largoOk = nueva.length >= 8;
  const coinciden = nueva.length > 0 && nueva === confirmar;

  // Cambio exitoso → vuelve al login solo
  useEffect(() => {
    if (!hecho) return;
    const t = setTimeout(() => navigate('/login', { replace: true }), REDIRECCION_MS);
    return () => clearTimeout(t);
  }, [hecho, navigate]);

  const enviar = async (e) => {
    e.preventDefault();
    if (!largoOk || !coinciden) return;
    setLoading(true);
    setError('');
    try {
      await api.resetPassword(token, email, undefined, nueva);
      setHecho(true);
    } catch (err) {
      setError(err.message || 'No se pudo cambiar la contraseña');
    } finally {
      setLoading(false);
    }
  };

  const tarjeta = (children) => (
    <div className="min-h-screen bg-club-dark-2 flex items-center justify-center p-4">
      <div className="bg-white/5 border border-white/10 rounded-3xl p-8 max-w-md w-full shadow-2xl">
        <img src="/logo-ierd.png" alt="IERD Duitama" className="h-14 mb-6" />
        {children}
      </div>
    </div>
  );

  if (!enlaceCompleto) {
    return tarjeta(
      <div className="text-center">
        <p className="text-5xl mb-3">⚠️</p>
        <h1 className="text-xl font-bold text-white mb-2">Enlace incompleto</h1>
        <p className="text-sm text-white/60 mb-6">Este enlace no es válido. Abre el que te enviamos por correo o solicita uno nuevo.</p>
        <Link to="/login" state={{ abrirOlvide: true }} className="inline-block bg-club-green hover:bg-club-green-light text-white font-semibold px-6 py-3 rounded-xl">Solicitar un enlace nuevo</Link>
      </div>
    );
  }

  if (hecho) {
    return tarjeta(
      <div className="text-center">
        <p className="text-5xl mb-3">✅</p>
        <h1 className="text-xl font-bold text-white mb-2">¡Contraseña actualizada!</h1>
        <p className="text-sm text-white/60 mb-6">Ya puedes iniciar sesión con tu nueva contraseña. Te llevamos al inicio de sesión…</p>
        <Link to="/login" replace className="inline-block bg-club-green hover:bg-club-green-light text-white font-semibold px-6 py-3 rounded-xl">Ir a iniciar sesión</Link>
      </div>
    );
  }

  return tarjeta(
    <>
      <h1 className="text-xl font-bold text-white mb-1">Elige tu nueva contraseña</h1>
      <p className="text-sm text-white/50 mb-6">Cuenta: <span className="text-white/80">{email}</span></p>

      <form onSubmit={enviar} className="space-y-4">
        <div>
          <label htmlFor="nueva" className="block text-xs font-medium text-white/60 mb-1">Nueva contraseña</label>
          <input id="nueva" type={verClave ? 'text' : 'password'} value={nueva} onChange={(e) => setNueva(e.target.value)} className={campo} autoComplete="new-password" required />
        </div>
        <div>
          <label htmlFor="confirmar" className="block text-xs font-medium text-white/60 mb-1">Confirmar contraseña</label>
          <input id="confirmar" type={verClave ? 'text' : 'password'} value={confirmar} onChange={(e) => setConfirmar(e.target.value)} className={campo} autoComplete="new-password" required />
        </div>
        <label className="flex items-center gap-2 text-xs text-white/50">
          <input type="checkbox" checked={verClave} onChange={(e) => setVerClave(e.target.checked)} /> Mostrar contraseñas
        </label>

        <ul className="text-xs space-y-1">
          <li className={largoOk ? 'text-club-green-light' : 'text-white/40'}>{largoOk ? '✓' : '○'} Al menos 8 caracteres</li>
          <li className={coinciden ? 'text-club-green-light' : 'text-white/40'}>{coinciden ? '✓' : '○'} Las dos contraseñas coinciden</li>
        </ul>

        {error && (
          <div className="bg-club-red/20 border border-club-red/30 rounded-xl p-3 text-club-red-light text-sm">
            {error}
            <div className="mt-2"><Link to="/login" state={{ abrirOlvide: true }} className="underline font-semibold">Solicitar un enlace nuevo</Link></div>
          </div>
        )}

        <button type="submit" disabled={loading || !largoOk || !coinciden} className="w-full bg-club-green hover:bg-club-green-light text-white font-semibold py-3 rounded-xl transition-all disabled:opacity-50">
          {loading ? 'Guardando...' : 'Guardar nueva contraseña'}
        </button>
      </form>
    </>
  );
}
