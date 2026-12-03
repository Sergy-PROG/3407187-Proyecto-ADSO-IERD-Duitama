import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { motion } from 'framer-motion';
import { usePasswordReset } from '../../hooks/usePasswordReset';

// Solo los acudientes se registran por su cuenta; profesores y administradores los crea un administrador.
const REG_ROLES = [
  { id: 'acudiente', label: 'Acudiente', icon: '👨‍👦' }
];

const emptyRegData = {
  role: 'acudiente',
  name: '',
  email: '',
  password: '',
  confirmPassword: '',
  sexo: '',
  telefono: '',
  cumpleanos: '',
  // acudiente
  parentesco: 'Padre',
  // estudiante directo
  // profesor
  eps: '',
  arl: '',
  // administrador
  cargo: '',
  fechaIngreso: ''
};

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, register } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [bloqueo, setBloqueo] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [showRegister, setShowRegister] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [regData, setRegData] = useState(emptyRegData);
  const [regError, setRegError] = useState('');
  const [regSuccess, setRegSuccess] = useState(false);
  const [regLoading, setRegLoading] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [isAdult, setIsAdult] = useState(false);

  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirmPassword, setShowRegConfirmPassword] = useState(false);
  const [passwordStrength, setPasswordStrength] = useState({ level: 0, label: '', color: '' });

  const [showForgot, setShowForgot] = useState(false);

  // Si el sistema cerró la sesión (cuenta suspendida o inactiva), se muestra el motivo una sola vez
  useEffect(() => {
    const flash = sessionStorage.getItem('ierd_flash');
    if (flash) {
      sessionStorage.removeItem('ierd_flash');
      try { setBloqueo(JSON.parse(flash)); } catch { /* aviso corrupto: se ignora */ }
    }
  }, []);

  // Se llega desde «Solicitar un enlace nuevo» (pantalla de restablecer): abre el modal directamente
  useEffect(() => {
    if (location.state?.abrirOlvide) setShowForgot(true);
  }, [location.state]);
  const [forgotEmail, setForgotEmail] = useState('');
  const passwordReset = usePasswordReset();

  const setReg = (field, value) => setRegData((prev) => ({ ...prev, [field]: value }));

  const openForgotModal = () => {
    setForgotEmail(email);
    passwordReset.reset();
    setShowForgot(true);
  };

  const closeForgotModal = () => setShowForgot(false);

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    await passwordReset.requestReset(forgotEmail);
  };

  const evaluatePasswordStrength = (pass) => {
    if (!pass) {
      setPasswordStrength({ level: 0, label: '', color: '' });
      return;
    }
    let score = 0;
    if (pass.length >= 8) score += 1;
    if (pass.length >= 12) score += 1;
    if (/[a-z]/.test(pass) && /[A-Z]/.test(pass)) score += 1;
    if (/[0-9]/.test(pass)) score += 1;
    if (/[!@#$%^&*(),.?":{}|<>]/.test(pass)) score += 1;

    let level, label, color;
    if (score <= 1) { level = 1; label = '🔴 Débil'; color = 'bg-club-red'; }
    else if (score <= 3) { level = 2; label = '🟡 Media'; color = 'bg-club-amber'; }
    else { level = 3; label = '🟢 Fuerte'; color = 'bg-club-green'; }
    setPasswordStrength({ level, label, color });
  };

  const doPasswordsMatch = () => regData.password && regData.confirmPassword && regData.password === regData.confirmPassword;

  const handleLogin = async (emailVal, passVal) => {
    setError('');
    setBloqueo(null);
    setLoading(true);
    try {
      const result = await login(emailVal, passVal, false);
      setLoading(false);
      if (result.success) {
        // OJO: estas llaves deben coincidir EXACTO con el ENUM `usuario.rol` de la base de datos.
        const redirectMap = { administrador: '/admin', profesor: '/profesor', estudiante: '/estudiante', acudiente: '/acudiente' };
        navigate(redirectMap[result.user.rol] || '/');
      } else if (result.code === 'CUENTA_SUSPENDIDA') {
        // Medida disciplinaria vigente (sanción por incumplir una norma)
        setBloqueo({
          titulo: '🚫 Cuenta suspendida', mensaje: result.error,
          pie: 'Puedes consultar las normas en la página «Normas y privacidad». Para presentar tus descargos, comunícate con la escuela.'
        });
      } else if (result.code === 'ACCESO_BLOQUEADO') {
        // Estudiante con inscripción/matrícula sin pagar (o suspendido por mora)
        setBloqueo({
          titulo: '🔒 Acceso pendiente de pago', mensaje: result.error,
          pie: 'Pídele a tu acudiente que ingrese con su cuenta, elija tu nombre y realice el pago en la pestaña «Pagos». Cuando el saldo llegue a $0, podrás entrar.'
        });
      } else {
        setError(result.error || 'Credenciales incorrectas');
      }
    } catch {
      setError('Error al conectar con el servidor');
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await handleLogin(email, password);
  };

  const openPrivacyModal = () => {
    setPrivacyAccepted(false);
    setIsAdult(false);
    setShowPrivacy(true);
  };

  const closePrivacyModal = () => setShowPrivacy(false);

  const acceptPrivacy = () => {
    if (privacyAccepted && isAdult) {
      setShowPrivacy(false);
      setShowRegister(true);
      setRegError('');
      setRegSuccess(false);
      setRegData(emptyRegData);
      setPasswordStrength({ level: 0, label: '', color: '' });
    }
  };

  // Arma el payload correcto según el rol elegido — cada uno llega a un
  // sub-flujo distinto en authController.register (registerAcudiente,
  // registerProfesor, registerAdministrador, registerEstudianteDirecto).
  const buildPayloadPorRol = () => {
    const { role, name, email, password, sexo, telefono, cumpleanos } = regData;
    const base = { rol: role, nombre: name, email, password, sexo, telefono, cumpleanos: cumpleanos || null, aceptaPoliticas: privacyAccepted };

    if (role === 'acudiente') {
      // Los hijos se registran después, con el botón "+" del panel del acudiente.
      return { ...base, parentesco: regData.parentesco };
    }
    if (role === 'profesor') {
      return { ...base, eps: regData.eps, arl: regData.arl };
    }
    // administrador
    return { ...base, eps: regData.eps, arl: regData.arl };
  };

  const validarCamposPorRol = () => {
    const { role, name, email, password, confirmPassword, sexo, telefono } = regData;
    if (!name || !email || !password || !confirmPassword || !sexo) return 'Nombre, correo, contraseña y sexo son obligatorios.';
    if (password !== confirmPassword) return 'Las contraseñas no coinciden.';
    if (password.length < 8) return 'La contraseña debe tener mínimo 8 caracteres.';

    if (role === 'acudiente' && !telefono) {
      return 'Tu teléfono es obligatorio.';
    }
    return null;
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setRegError('');
    if (!privacyAccepted || !isAdult) { setRegError('Debes aceptar la política de privacidad y confirmar ser mayor de edad.'); return; }

    const validationError = validarCamposPorRol();
    if (validationError) { setRegError(validationError); return; }

    setRegLoading(true);
    const result = await register(buildPayloadPorRol());
    setRegLoading(false);

    if (!result.success) { setRegError(result.error || 'No se pudo completar el registro.'); return; }
    setRegSuccess(true);
    setTimeout(() => {
      setShowRegister(false);
      setRegSuccess(false);
      setRegData(emptyRegData);
      setPasswordStrength({ level: 0, label: '', color: '' });
    }, 2000);
  };

  const PasswordStrengthIndicator = () => {
    if (!regData.password) return null;
    const getWidth = () => { if (passwordStrength.level === 1) return 'w-1/3'; if (passwordStrength.level === 2) return 'w-2/3'; if (passwordStrength.level === 3) return 'w-full'; return 'w-0'; };
    const getLabel = () => { if (regData.password.length < 8) return '⚠️ Muy corta (mínimo 8 caracteres)'; return passwordStrength.label; };
    return (
      <div className="mt-2">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs text-white/60">Fortaleza:</span>
          <span className={`text-xs font-semibold ${passwordStrength.color === 'bg-club-red' ? 'text-club-red' : passwordStrength.color === 'bg-club-amber' ? 'text-club-amber' : 'text-club-green'}`}>{getLabel()}</span>
        </div>
        <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
          <div className={`h-full rounded-full transition-all duration-300 ${passwordStrength.color || 'bg-white/10'} ${getWidth()}`}></div>
        </div>
        {regData.password.length > 0 && regData.password.length < 8 && <p className="text-[10px] text-club-red/70 mt-1">La contraseña debe tener al menos 8 caracteres</p>}
      </div>
    );
  };

  const PasswordMatchIndicator = () => {
    if (!regData.confirmPassword) return null;
    const matches = doPasswordsMatch();
    return <div className="mt-2 flex items-center gap-2"><span className={`text-xs font-semibold ${matches ? 'text-club-green' : 'text-club-red'}`}>{matches ? '✅ Las contraseñas coinciden' : '❌ Las contraseñas no coinciden'}</span></div>;
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden bg-club-dark-2">
      <div className="absolute inset-0 bg-gradient-to-br from-club-green/20 via-club-dark-2 to-club-dark-2" />

      {/* ===== MODAL RESTABLECER CONTRASEÑA ===== */}
      {showForgot && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-club-dark-2 border border-white/10 rounded-3xl p-8 max-w-md w-full shadow-2xl relative">
            <button onClick={closeForgotModal} className="absolute top-4 right-4 text-white/40 hover:text-white transition-colors">✕</button>
            <h2 className="text-xl font-bold text-white mb-1">Restablecer contraseña</h2>
            <p className="text-sm text-white/40 mb-6">
              {passwordReset.step === 'request' && 'Escribe tu correo y te enviaremos un enlace para elegir una contraseña nueva'}
              {passwordReset.step === 'sent' && 'Revisa tu bandeja de entrada'}
            </p>

            {passwordReset.step === 'request' && (
              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-white/60 mb-1">Correo electrónico</label>
                  <input type="email" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/20 focus:ring-2 focus:ring-club-green outline-none" required />
                </div>
                {passwordReset.error && <div className="bg-club-red/20 border border-club-red/30 rounded-xl p-3 text-club-red-light text-sm">{passwordReset.error}</div>}
                <button type="submit" disabled={passwordReset.loading} className="w-full bg-club-green hover:bg-club-green-light text-white font-semibold py-3 rounded-xl transition-all disabled:opacity-50">{passwordReset.loading ? 'Enviando...' : 'Enviar enlace de restablecimiento'}</button>
              </form>
            )}

            {passwordReset.step === 'sent' && (
              <div className="space-y-4 text-center">
                <div className="text-5xl">📧</div>
                <p className="text-white/80 text-sm">{passwordReset.info}</p>
                <p className="text-white/40 text-xs">El enlace vence en 60 minutos y solo sirve una vez. Al abrirlo podrás elegir tu nueva contraseña.</p>
                {passwordReset.devEnlace && (
                  <div className="bg-club-amber/10 border border-club-amber/30 rounded-xl p-3 text-club-amber text-xs text-left">
                    <p className="font-semibold mb-1">🔧 Modo demostración (el servidor no tiene correo configurado)</p>
                    <a href={passwordReset.devEnlace} className="underline break-all">{passwordReset.devEnlace}</a>
                  </div>
                )}
                <button onClick={closeForgotModal} className="w-full bg-club-green hover:bg-club-green-light text-white font-semibold py-3 rounded-xl transition-all">Entendido</button>
              </div>
            )}
          </motion.div>
        </div>
      )}

      {/* ===== MODAL PRIVACIDAD ===== */}
      {showPrivacy && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-club-dark-2 border border-white/10 rounded-3xl p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <button onClick={closePrivacyModal} className="absolute top-4 right-4 text-white/40 hover:text-white transition-colors">✕</button>
            <h2 className="text-xl font-bold text-white mb-4">📋 Tratamiento de datos personales</h2>
            <div className="text-sm text-white/60 space-y-3 mb-6 max-h-64 overflow-y-auto pr-2">
              <p>La Escuela IERD Duitama, en cumplimiento de la Ley 1581 de 2012 y el Decreto 1377 de 2013, informa que los datos personales recolectados serán tratados con la finalidad de gestionar el proceso académico, administrativo y de comunicaciones institucionales.</p>
              <p>Como titular de la información, usted tiene derecho a conocer, actualizar, rectificar y suprimir sus datos personales, así como a revocar la autorización otorgada para su tratamiento.</p>
              <p>Los datos serán almacenados de forma segura y no serán compartidos con terceros sin su autorización previa, salvo obligación legal.</p>
              <p>Para ejercer sus derechos, puede contactar a la administración institucional a través de los canales oficiales.</p>
              <p>El uso de la plataforma está sujeto a unas <strong className="text-white/80">normas de uso</strong>; su incumplimiento puede generar una advertencia, la suspensión temporal o el bloqueo de la cuenta, con derecho a presentar descargos.{' '}
                <a href="/normas" target="_blank" rel="noopener noreferrer" className="text-club-green-light underline">Leer las normas y la política completa</a>.</p>
            </div>
            <div className="space-y-3 mb-6">
              <label className="flex items-start gap-3 cursor-pointer">
                <input type="checkbox" checked={privacyAccepted} onChange={(e) => setPrivacyAccepted(e.target.checked)} className="mt-1 w-4 h-4 accent-club-green rounded" />
                <span className="text-sm text-white/70">He leído y acepto las normas de uso y el tratamiento de mis datos personales conforme a la política de privacidad institucional.</span>
              </label>
              <label className="flex items-start gap-3 cursor-pointer">
                <input type="checkbox" checked={isAdult} onChange={(e) => setIsAdult(e.target.checked)} className="mt-1 w-4 h-4 accent-club-green rounded" />
                <span className="text-sm text-white/70">Confirmo ser mayor de edad (18+) o actuar como representante legal de un menor de edad.</span>
              </label>
            </div>
            <button onClick={acceptPrivacy} disabled={!privacyAccepted || !isAdult} className="w-full bg-club-green hover:bg-club-green-light text-white font-semibold py-3 rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed">
              Continuar con el registro
            </button>
          </motion.div>
        </div>
      )}

      {/* ===== MODAL REGISTRO (formulario cambia según el rol elegido) ===== */}
      {showRegister && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-club-dark-2 border border-white/10 rounded-3xl p-8 max-w-md w-full shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <button onClick={() => setShowRegister(false)} className="absolute top-4 right-4 text-white/40 hover:text-white transition-colors">✕</button>
            <h2 className="text-xl font-bold text-white mb-1">Crear nueva cuenta</h2>
            <p className="text-sm text-white/40 mb-6">Elige tu rol y completa los datos correspondientes</p>

            {regSuccess ? (
              <div className="text-center space-y-4 py-8">
                <div className="text-5xl">✅</div>
                <p className="text-white font-semibold">¡Registro exitoso!</p>
                <p className="text-sm text-white/50">Ya puedes iniciar sesión.</p>
              </div>
            ) : (
              <form onSubmit={handleRegister} className="space-y-4">
                {/* Selector de rol: REAL, cambia los campos de abajo */}
                <div className="grid grid-cols-4 gap-2">
                  {REG_ROLES.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setReg('role', r.id)}
                      className={`p-2 rounded-xl border text-center transition-all ${regData.role === r.id ? 'bg-club-green/20 border-club-green text-white' : 'border-white/10 text-white/40 hover:border-white/30'}`}
                    >
                      <div className="text-lg">{r.icon}</div>
                      <p className="text-[10px] font-semibold leading-tight mt-0.5">{r.label}</p>
                    </button>
                  ))}
                </div>

                {(regData.role === 'profesor' || regData.role === 'administrador') && (
                  <p className="text-[11px] text-club-amber/80 bg-club-amber/10 border border-club-amber/20 rounded-lg p-2">
                    ⚠️ Esta cuenta queda activa de inmediato, sin aprobación previa. Úsala solo si en verdad cumples ese rol en la escuela.
                  </p>
                )}

                <div>
                  <label htmlFor="reg-name" className="block text-xs font-medium text-white/60 mb-1">Nombre completo</label>
                  <input id="reg-name" type="text" value={regData.name} onChange={(e) => setReg('name', e.target.value)} className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/20 focus:ring-2 focus:ring-club-green outline-none" placeholder="Ej: Juan Pérez" required />
                </div>

                <div>
                  <label htmlFor="reg-email" className="block text-xs font-medium text-white/60 mb-1">Correo electrónico</label>
                  <input id="reg-email" type="email" value={regData.email} onChange={(e) => setReg('email', e.target.value)} className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/20 focus:ring-2 focus:ring-club-green outline-none" placeholder="correo@ejemplo.com" required />
                </div>

                <div>
                  <label htmlFor="reg-password" className="block text-xs font-medium text-white/60 mb-1">Contraseña</label>
                  <div className="relative">
                    <input id="reg-password" type={showRegPassword ? 'text' : 'password'} value={regData.password} onChange={(e) => { setReg('password', e.target.value); evaluatePasswordStrength(e.target.value); }} className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/20 focus:ring-2 focus:ring-club-green outline-none pr-10" placeholder="Mínimo 8 caracteres" required />
                    <button type="button" onClick={() => setShowRegPassword(!showRegPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/70 transition-colors">{showRegPassword ? '👁️' : '👁️‍🗨️'}</button>
                  </div>
                  <PasswordStrengthIndicator />
                </div>

                <div>
                  <label htmlFor="reg-confirm" className="block text-xs font-medium text-white/60 mb-1">Confirmar contraseña</label>
                  <div className="relative">
                    <input id="reg-confirm" type={showRegConfirmPassword ? 'text' : 'password'} value={regData.confirmPassword} onChange={(e) => setReg('confirmPassword', e.target.value)} className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/20 focus:ring-2 focus:ring-club-green outline-none pr-10" required />
                    <button type="button" onClick={() => setShowRegConfirmPassword(!showRegConfirmPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/70 transition-colors">{showRegConfirmPassword ? '👁️' : '👁️‍🗨️'}</button>
                  </div>
                  <PasswordMatchIndicator />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="reg-sexo" className="block text-xs font-medium text-white/60 mb-1">Sexo</label>
                    <select id="reg-sexo" value={regData.sexo} onChange={(e) => setReg('sexo', e.target.value)} className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white focus:ring-2 focus:ring-club-green outline-none" required>
                      <option value="" className="text-black">Selecciona...</option>
                      <option value="masculino" className="text-black">Masculino</option>
                      <option value="femenino" className="text-black">Femenino</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="reg-cumple" className="block text-xs font-medium text-white/60 mb-1">Fecha de nacimiento</label>
                    <input id="reg-cumple" type="date" value={regData.cumpleanos} onChange={(e) => setReg('cumpleanos', e.target.value)} className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white focus:ring-2 focus:ring-club-green outline-none" />
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-phone" className="block text-xs font-medium text-white/60 mb-1">Teléfono {regData.role === 'acudiente' ? '' : '(opcional)'}</label>
                  <input id="reg-phone" type="tel" value={regData.telefono} onChange={(e) => setReg('telefono', e.target.value)} className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/20 focus:ring-2 focus:ring-club-green outline-none" placeholder="Ej: 3101234567" required={regData.role === 'acudiente'} />
                </div>

                {/* ===== Campos exclusivos por rol ===== */}
                {regData.role === 'acudiente' && (
                  <>
                    <div>
                      <label htmlFor="reg-parentesco" className="block text-xs font-medium text-white/60 mb-1">Parentesco</label>
                      <select id="reg-parentesco" value={regData.parentesco} onChange={(e) => setReg('parentesco', e.target.value)} className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white focus:ring-2 focus:ring-club-green outline-none">
                        <option value="Padre" className="text-black">Padre</option>
                        <option value="Madre" className="text-black">Madre</option>
                        <option value="Tutor" className="text-black">Tutor legal</option>
                      </select>
                    </div>
                  </>
                )}


                {regData.role === 'profesor' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="reg-eps" className="block text-xs font-medium text-white/60 mb-1">EPS (opcional)</label>
                      <input id="reg-eps" type="text" value={regData.eps} onChange={(e) => setReg('eps', e.target.value)} className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/20 focus:ring-2 focus:ring-club-green outline-none" />
                    </div>
                    <div>
                      <label htmlFor="reg-arl" className="block text-xs font-medium text-white/60 mb-1">ARL (opcional)</label>
                      <input id="reg-arl" type="text" value={regData.arl} onChange={(e) => setReg('arl', e.target.value)} className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/20 focus:ring-2 focus:ring-club-green outline-none" />
                    </div>
                  </div>
                )}

                {regData.role === 'administrador' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="reg-eps-admin" className="block text-xs font-medium text-white/60 mb-1">EPS (opcional)</label>
                      <input id="reg-eps-admin" type="text" value={regData.eps} onChange={(e) => setReg('eps', e.target.value)} className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/20 focus:ring-2 focus:ring-club-green outline-none" />
                    </div>
                    <div>
                      <label htmlFor="reg-arl-admin" className="block text-xs font-medium text-white/60 mb-1">ARL (opcional)</label>
                      <input id="reg-arl-admin" type="text" value={regData.arl} onChange={(e) => setReg('arl', e.target.value)} className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/20 focus:ring-2 focus:ring-club-green outline-none" />
                    </div>
                  </div>
                )}

                {regData.role === 'acudiente' && (
                  <p className="text-[11px] text-white/30">
                    Después de crear tu cuenta podrás registrar a tus hijos con el botón «+» de tu panel e
                    inscribirlos pagando la inscripción y la matrícula.
                  </p>
                )}

                {regError && <div className="bg-club-red/20 border border-club-red/30 rounded-xl p-3 text-club-red-light text-sm">{regError}</div>}

                <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} type="submit" disabled={regLoading} className="w-full bg-club-green hover:bg-club-green-light text-white font-semibold py-3 rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed">
                  {regLoading ? <div className="flex items-center justify-center gap-2"><div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />Creando cuenta...</div> : 'Crear cuenta'}
                </motion.button>
              </form>
            )}
          </motion.div>
        </div>
      )}

      {/* ===== LOGIN PRINCIPAL ===== */}
      <div className="relative z-10 bg-white/10 backdrop-blur-xl border border-white/10 rounded-3xl p-8 max-w-md w-full shadow-2xl">
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="text-center mb-8">
          <img src="/logo-ierd.png" alt="IERD Duitama" className="h-16 mx-auto mb-3" />
          <h1 className="text-2xl font-bold text-white">Iniciar Sesión</h1>
          <p className="text-sm text-white/40">Escuela de Fútbol IERD Duitama</p>
        </motion.div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-medium text-white/60 mb-1">Correo electrónico</label>
            <input id="login-email" name="email" type="text" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tucorreo@ejemplo.com" className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/20 focus:ring-2 focus:ring-club-green outline-none transition-all" required />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-medium text-white/60 mb-1">Contraseña</label>
            <div className="relative">
              <input id="login-password" name="password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/20 focus:ring-2 focus:ring-club-green outline-none transition-all pr-10" required />
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/70 transition-colors">{showPassword ? '👁️' : '👁️‍🗨️'}</button>
            </div>
            <div className="text-right mt-2">
              <button type="button" onClick={openForgotModal} className="text-xs text-club-green-light hover:text-white underline transition-colors">
                ¿Olvidaste tu contraseña?
              </button>
            </div>
          </div>

          {bloqueo && (
            <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="bg-club-amber/15 border border-club-amber/40 rounded-xl p-4 text-sm">
              <p className="font-semibold text-club-amber mb-1">{bloqueo.titulo}</p>
              <p className="text-white/80">{bloqueo.mensaje}</p>
              <p className="text-white/50 text-xs mt-2">{bloqueo.pie}</p>
            </motion.div>
          )}

          {error && <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} className="bg-club-red/20 border border-club-red/30 rounded-xl p-3 text-club-red-light text-sm">{error}</motion.div>}

          <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} type="submit" disabled={loading} className="w-full bg-club-green hover:bg-club-green-light text-white font-semibold py-3 rounded-xl transition-all hover:shadow-lg hover:shadow-club-green/25 disabled:opacity-50 disabled:cursor-not-allowed">
            {loading ? <div className="flex items-center justify-center gap-2"><div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />Verificando...</div> : 'Iniciar Sesión'}
          </motion.button>
        </form>

        <div className="mt-5 pt-4 border-t border-white/10 text-center">
          <p className="text-[12px] text-white/40 mb-3">¿No tienes una cuenta?</p>
          <button onClick={openPrivacyModal} className="w-full bg-white/5 hover:bg-white/10 border border-white/20 text-white font-medium py-3 rounded-xl transition-all hover:-translate-y-0.5 flex items-center justify-center gap-2 text-sm"><span>👤</span> Crear nueva cuenta</button>
        </div>

        <div className="mt-4 text-center">
          <a href="/" className="text-xs text-white/30 hover:text-white/60 transition-colors">← Volver al sitio</a>
        </div>
      </div>
    </div>
  );
}
