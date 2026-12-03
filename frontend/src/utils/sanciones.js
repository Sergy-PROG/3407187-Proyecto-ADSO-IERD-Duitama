// Etiquetas y colores compartidos por el módulo de sanciones y la página pública de normas.
export const CATEGORIAS = {
  privacidad: { label: 'Privacidad y datos personales', icono: '🔐' },
  seguridad: { label: 'Seguridad de la plataforma', icono: '🛡️' },
  pagos: { label: 'Pagos', icono: '💳' },
  convivencia: { label: 'Convivencia', icono: '🤝' },
  uso_indebido: { label: 'Uso indebido', icono: '⚠️' }
};

export const GRAVEDAD = {
  leve: { label: 'Leve', color: 'bg-club-amber-50 text-club-amber' },
  grave: { label: 'Grave', color: 'bg-orange-50 text-orange-600' },
  muy_grave: { label: 'Muy grave', color: 'bg-club-red-50 text-club-red' }
};

export const TIPOS = {
  advertencia: { label: 'Advertencia', color: 'bg-club-amber-50 text-club-amber', efecto: 'Queda registrada en el historial; no bloquea el acceso.' },
  suspension_temporal: { label: 'Suspensión temporal', color: 'bg-orange-50 text-orange-600', efecto: 'La cuenta no podrá iniciar sesión durante el tiempo indicado, y se cierra su sesión abierta.' },
  bloqueo_definitivo: { label: 'Bloqueo definitivo', color: 'bg-club-red-50 text-club-red', efecto: 'La cuenta no podrá iniciar sesión hasta que un administrador revoque la medida.' }
};

export const ESTADO_EFECTIVO = {
  vigente: { label: 'Vigente', color: 'bg-club-red-50 text-club-red' },
  advertencia: { label: 'Advertencia', color: 'bg-club-amber-50 text-club-amber' },
  cumplida: { label: 'Cumplida', color: 'bg-stone-100 text-stone-500' },
  revocada: { label: 'Revocada', color: 'bg-club-green-50 text-club-green' }
};

export const ROL_LABEL = { administrador: 'Administrador', profesor: 'Profesor', estudiante: 'Estudiante', acudiente: 'Acudiente' };
