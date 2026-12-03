import { motion } from 'framer-motion';
import { formatFecha } from '../../utils/fechas';

const colorPromedio = (promedio) => {
  if (promedio >= 8) return 'text-club-green';
  if (promedio >= 6) return 'text-club-amber';
  return 'text-club-red';
};

// RF-027/028/029: cada nota trae { nota_id, fecha, profesor_nombre, detalle:
// [{ especialidad, calificacion }, ...] } — esto es exactamente lo que le
// tiene que aparecer al estudiante y a su(s) acudiente(s) al consultarla.
export default function NotaCard({ nota, index = 0 }) {
  const detalle = nota.detalle || [];
  const promedio = detalle.length > 0
    ? detalle.reduce((sum, d) => sum + Number(d.calificacion), 0) / detalle.length
    : 0;

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.05 * index }}
      className="p-4 bg-stone-50 rounded-xl hover:bg-stone-100 transition-colors"
    >
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="font-semibold text-neutral-800">
            {formatFecha(nota.fecha, { day: '2-digit', month: 'long', year: 'numeric' })}
          </p>
          <p className="text-xs text-neutral-500">Registrada por {nota.profesor_nombre}</p>
        </div>
        <span className={`text-xl font-bold ${colorPromedio(promedio)}`}>
          {promedio.toFixed(1)}/10
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {detalle.map((d) => (
          <span
            key={d.especialidad_id}
            className="text-xs font-medium bg-white border border-stone-200 rounded-full px-3 py-1 text-neutral-600"
          >
            {d.especialidad}: <span className="font-bold text-neutral-800">{d.calificacion}</span>
            {d.desempeno && <span className="ml-1 text-neutral-400">· {d.desempeno}</span>}
          </span>
        ))}
      </div>
    </motion.div>
  );
}
