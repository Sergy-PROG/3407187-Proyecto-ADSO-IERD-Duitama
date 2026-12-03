import { useState, useEffect } from 'react';
import { api } from '../../../services/api';
import { hoyISO } from '../../../utils/fechas';

const ESTADOS = ['presente', 'no_presente', 'justificado'];
const ESTADO_LABEL = { presente: 'Presente', no_presente: 'Ausente', justificado: 'Justificado' };
const ESTADO_CFG = {
  presente: 'bg-club-green-50 text-club-green',
  no_presente: 'bg-club-red-50 text-club-red',
  justificado: 'bg-club-amber-50 text-club-amber'
};

export default function AsistenciaTab({ soloProfesorId } = {}) {
  const [cursos, setCursos] = useState([]);
  const [cursoId, setCursoId] = useState('');
  const [fecha, setFecha] = useState(hoyISO());
  const [estudiantesDelCurso, setEstudiantesDelCurso] = useState([]);
  const [asistenciasDelDia, setAsistenciasDelDia] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      const todos = await api.getCursos();
      setCursos(soloProfesorId ? todos.filter((c) => c.profesor_id === soloProfesorId) : todos);
    })();
  }, [soloProfesorId]);

  const cargar = async () => {
    if (!cursoId) return;
    setLoading(true);
    const [alumnos, asis] = await Promise.all([
      api.getEstudiantes({ curso_id: cursoId, estado: 'activa' }), // solo se toma asistencia a inscripciones activas
      api.getAsistenciasByCurso(cursoId, fecha)
    ]);
    setEstudiantesDelCurso(alumnos);
    setAsistenciasDelDia(asis);
    setLoading(false);
  };

  useEffect(() => { cargar(); }, [cursoId, fecha]);

  const registroDe = (estudianteId) => asistenciasDelDia.find((a) => a.estudiante_id === estudianteId);

  const marcar = async (estudianteId, estado) => {
    try {
      // El backend registra o corrige (upsert) la asistencia de ese estudiante en esa sesión
      await api.registrarAsistencia({ estudiante_id: estudianteId, curso_id: Number(cursoId), fecha, estado });
      await cargar();
    } catch (err) {
      alert(err.message || 'No se pudo guardar la asistencia');
    }
  };

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100">
      <div className="flex items-center justify-between mb-6">
        <h2 className="font-semibold text-lg">✅ Asistencia</h2>
        <div className="flex items-center gap-3">
          <select value={cursoId} onChange={(e) => setCursoId(e.target.value)} className="text-sm border border-stone-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-club-green outline-none">
            <option value="">Selecciona un curso...</option>
            {cursos.map((c) => <option key={c.curso_id} value={c.curso_id}>{c.nombre_grupo} ({c.categoria_nombre})</option>)}
          </select>
          <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="text-sm border border-stone-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-club-green outline-none" />
        </div>
      </div>

      {!cursoId ? (
        <p className="text-center text-neutral-400 py-8">Elige un curso y una fecha</p>
      ) : loading ? (
        <p className="text-center text-neutral-400 py-8">Cargando...</p>
      ) : estudiantesDelCurso.length === 0 ? (
        <p className="text-center text-neutral-400 py-8">Este curso no tiene estudiantes inscritos</p>
      ) : (
        <div className="space-y-2">
          {estudiantesDelCurso.map((est) => {
            const registro = registroDe(est.id);
            return (
              <div key={est.id} className="flex items-center justify-between p-3 bg-stone-50 rounded-xl">
                <span className="text-sm font-medium text-neutral-700">{est.nombre}</span>
                <div className="flex gap-2">
                  {ESTADOS.map((estado) => (
                    <button
                      key={estado} onClick={() => marcar(est.id, estado)}
                      className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors ${
                        registro?.estado === estado ? ESTADO_CFG[estado] + ' border-transparent' : 'bg-white border-stone-200 text-neutral-400 hover:border-stone-300'
                      }`}
                    >
                      {ESTADO_LABEL[estado]}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
