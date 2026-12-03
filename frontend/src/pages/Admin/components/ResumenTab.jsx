import { useState, useEffect } from 'react';
import { api } from '../../../services/api';

export default function ResumenTab() {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    (async () => {
      const [estudiantes, profesores, cursos, categorias, pagos, noticias, sanciones] = await Promise.all([
        api.getEstudiantes(), api.getProfesores(), api.getCursos(), api.getCategorias(), api.getPagos(), api.getNoticias(),
        api.getSancionesResumen().catch(() => ({ vigentes: 0 }))
      ]);
      setStats({
        estudiantes: estudiantes.length,
        activos: estudiantes.filter((e) => e.estado === 'activa').length,
        pendientes: estudiantes.filter((e) => e.estado === 'pendiente').length,
        profesores: profesores.length,
        cursos: cursos.length,
        categorias: categorias.length,
        pagosVencidos: pagos.filter((p) => p.estado === 'vencido').length,
        noticias: noticias.length,
        sanciones: sanciones.vigentes
      });
    })();
  }, []);

  if (!stats) return <div className="text-center py-16 text-neutral-400">Cargando resumen...</div>;

  const cards = [
    { label: 'Estudiantes', value: stats.estudiantes, sub: `${stats.activos} activos · ${stats.pendientes} pendientes de pago`, icon: '🎓' },
    { label: 'Profesores', value: stats.profesores, icon: '👨‍🏫' },
    { label: 'Cursos', value: stats.cursos, icon: '🏟️' },
    { label: 'Categorías', value: stats.categorias, icon: '🏷️' },
    { label: 'Pagos vencidos', value: stats.pagosVencidos, icon: '⚠️', danger: stats.pagosVencidos > 0 },
    { label: 'Noticias publicadas', value: stats.noticias, icon: '📰' },
    { label: 'Sanciones vigentes', value: stats.sanciones, icon: '🛡️', danger: stats.sanciones > 0 }
  ];

  return (
    <div>
      <div className="bg-gradient-to-r from-club-green/90 to-club-dark-2 rounded-2xl p-8 text-white mb-6">
        <h2 className="text-2xl font-bold">Panel de Administración</h2>
        <p className="text-white/70 mt-2">Resumen general de la escuela</p>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {cards.map((c) => (
          <div key={c.label} className="bg-white rounded-2xl p-5 border border-stone-100 shadow-sm">
            <div className="text-2xl mb-1">{c.icon}</div>
            <p className={`text-2xl font-extrabold ${c.danger ? 'text-club-red' : 'text-neutral-800'}`}>{c.value}</p>
            <p className="text-sm text-neutral-500">{c.label}</p>
            {c.sub && <p className="text-xs text-neutral-400 mt-1">{c.sub}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
