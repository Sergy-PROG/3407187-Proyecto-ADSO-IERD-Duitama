import { useState } from 'react';
import { api } from '../services/api';

// Paso 1 de "olvidé mi contraseña": pedir el enlace. El backend lo envía por
// correo; el cambio de la contraseña se hace en /restablecer-contrasena (el
// enlace del correo lleva ahí). Pasos: 'request' → 'sent'.
export function usePasswordReset() {
  const [step, setStep] = useState('request');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [devEnlace, setDevEnlace] = useState('');

  const reset = () => {
    setStep('request');
    setLoading(false);
    setError('');
    setInfo('');
    setDevEnlace('');
  };

  const requestReset = async (email) => {
    setLoading(true);
    setError('');
    try {
      const result = await api.forgotPassword(email);
      setInfo(result.message || 'Si el correo está registrado, te enviamos un mensaje con el enlace.');
      // Solo existe cuando el servidor no tiene correo configurado (demostración)
      setDevEnlace(result.devEnlace || '');
      setStep('sent');
    } catch (err) {
      setError(err.message || 'No se pudo enviar la solicitud');
    } finally {
      setLoading(false);
    }
  };

  return { step, loading, error, info, devEnlace, requestReset, reset };
}
