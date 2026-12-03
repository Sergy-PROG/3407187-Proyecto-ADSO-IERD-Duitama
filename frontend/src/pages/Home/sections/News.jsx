import { useState, useEffect } from 'react';
import { api } from '../../../services/api';

export default function News() {
  const [noticias, setNoticias] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setNoticias(await api.getNoticias());
      setLoading(false);
    })();
  }, []);

  return (
    <section id="noticias" className="py-20 lg:py-32 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-14">
          <span className="inline-block text-club-green text-xs font-semibold uppercase tracking-widest mb-4">Noticias</span>
          <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl text-neutral-900 tracking-tight mb-4">
            Últimas <span className="text-club-red">novedades</span>
          </h2>
        </div>

        {loading ? (
          <p className="text-center text-neutral-400">Cargando noticias...</p>
        ) : noticias.length === 0 ? (
          <p className="text-center text-neutral-400">Todavía no hay noticias publicadas. ¡Vuelve pronto!</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {noticias.map((n) => (
              <div key={n.id} className="bg-stone-50 rounded-2xl overflow-hidden transition-all duration-300 border border-stone-100 card-hover">
                <div className="relative h-48 overflow-hidden bg-club-dark-2 flex items-center justify-center">
                  {n.foto ? (
                    <img src={n.foto} alt={n.categoria || n.titulo} className="w-full h-full object-cover transition-transform duration-500 hover:scale-105" />
                  ) : (
                    <span className="text-5xl">⚽</span>
                  )}
                  {n.categoria && (
                    <div className="absolute top-3 left-3 bg-club-green">
                      <span className="text-white text-xs font-bold px-3 py-1 rounded-full">{n.categoria}</span>
                    </div>
                  )}
                </div>
                <div className="p-5">
                  <div className="text-xs text-neutral-400 mb-2 flex items-center gap-2">
                    <span>📅</span> {new Date(n.fecha_publicacion).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </div>
                  <h3 className="font-semibold text-neutral-900 mb-2 line-clamp-2">{n.titulo}</h3>
                  <p className="text-sm text-neutral-500 line-clamp-3">{n.cuerpo}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
