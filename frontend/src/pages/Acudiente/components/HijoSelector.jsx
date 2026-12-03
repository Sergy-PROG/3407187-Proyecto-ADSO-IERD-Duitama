import { motion } from 'framer-motion';

// Chips de los hijos del acudiente (con un indicador de si tienen acceso o
// están pendientes de pago) y el botón "+" para registrar otro hijo.
export default function HijoSelector({ hijos, hijoActivoId, onSelect, onAgregar }) {
  return (
    <div className="bg-white rounded-2xl p-4 shadow-sm border border-stone-100 mb-6">
      <p className="text-xs font-semibold text-neutral-400 uppercase tracking-wide mb-3">
        {hijos.length > 1 ? 'Viendo información de' : 'Mis hijos'}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {hijos.map((hijo) => {
          const activo = hijo.estudiante_id === hijoActivoId;
          const alDia = hijo.acceso?.activo;
          return (
            <motion.button
              key={hijo.estudiante_id}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => onSelect(hijo.estudiante_id)}
              className={`px-4 py-2 rounded-xl text-sm font-medium border transition-all flex items-center gap-2 ${
                activo
                  ? 'bg-club-green text-white border-club-green shadow-sm'
                  : 'bg-stone-50 text-neutral-600 border-stone-200 hover:bg-stone-100'
              }`}
            >
              <span
                title={alDia ? 'Acceso habilitado' : 'Pendiente de pago'}
                className={`w-2 h-2 rounded-full ${alDia ? 'bg-green-400' : 'bg-amber-400'}`}
              />
              {hijo.estudiante_nombre}
              {hijo.grupo && (
                <span className={`text-xs ${activo ? 'text-white/70' : 'text-neutral-400'}`}>({hijo.grupo})</span>
              )}
            </motion.button>
          );
        })}

        <motion.button
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.95 }}
          onClick={onAgregar}
          title="Agregar otro hijo"
          aria-label="Agregar hijo"
          className="flex items-center gap-2 pl-2 pr-4 py-1.5 rounded-xl border-2 border-dashed border-club-green/40 text-club-green hover:bg-club-green-50 text-sm font-semibold transition-colors"
        >
          <span className="w-7 h-7 rounded-lg bg-club-green text-white flex items-center justify-center text-xl leading-none">+</span>
          Agregar hijo
        </motion.button>
      </div>
    </div>
  );
}
