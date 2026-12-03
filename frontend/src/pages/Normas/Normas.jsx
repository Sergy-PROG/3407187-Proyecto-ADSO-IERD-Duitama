import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api';
import { CATEGORIAS, GRAVEDAD, TIPOS } from '../../utils/sanciones';

const seccion = 'bg-white rounded-2xl p-6 md:p-8 shadow-sm border border-stone-100 mb-6 print:shadow-none print:border-stone-300';

const DERECHOS = [
  'Conocer, actualizar y rectificar sus datos personales.',
  'Solicitar prueba de la autorización que otorgó para el tratamiento de sus datos.',
  'Ser informado, previa solicitud, sobre el uso que se ha dado a sus datos.',
  'Presentar quejas ante la Superintendencia de Industria y Comercio por infracciones a la ley de protección de datos.',
  'Revocar la autorización y/o solicitar la supresión de sus datos cuando no exista un deber legal o contractual de conservarlos.',
  'Acceder en forma gratuita a sus datos personales que hayan sido objeto de tratamiento.'
];

// Página PÚBLICA (no requiere iniciar sesión): política de tratamiento de datos personales,
// normas de uso (las mismas que el administrador usa al sancionar) y procedimiento de medidas.
export default function Normas() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getNormas().then(setData).catch((e) => setError(e.message));
  }, []);

  const porCategoria = data ? Object.keys(CATEGORIAS).map((c) => ({ c, lista: data.normas.filter((n) => n.categoria === c) })).filter((g) => g.lista.length) : [];

  return (
    <div className="min-h-screen bg-stone-50">
      <header className="bg-club-dark-2 text-white print:bg-white print:text-black">
        <div className="max-w-4xl mx-auto px-4 py-6 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <img src="/logo-ierd.png" alt="IERD Duitama" className="h-12" />
            <div>
              <h1 className="text-xl md:text-2xl font-bold">Normas de uso y política de privacidad</h1>
              <p className="text-xs text-white/60 print:text-black/60">Escuela de Fútbol IERD Duitama{data ? ` · Versión ${data.version}` : ''}</p>
            </div>
          </div>
          <div className="flex items-center gap-4 text-sm print:hidden">
            <button onClick={() => window.print()} className="text-white/70 hover:text-white">🖨️ Imprimir</button>
            <Link to="/" className="text-club-green-light hover:underline">← Volver</Link>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8">
        <section className={seccion}>
          <h2 className="text-xl font-bold text-neutral-800 mb-4">1. Política de tratamiento de datos personales</h2>
          <div className="space-y-4 text-sm text-neutral-600 leading-relaxed">
            <p><strong className="text-neutral-800">Responsable.</strong> La Escuela de Fútbol IERD Duitama, a través de su administración, es la responsable del tratamiento de los datos personales que se registran en esta plataforma, conforme a la Ley 1581 de 2012 y sus normas reglamentarias.</p>
            <div>
              <strong className="text-neutral-800">Datos que se tratan</strong>
              <ul className="list-disc pl-5 mt-1 space-y-1">
                <li>Identificación: nombre, documento, fecha de nacimiento y sexo.</li>
                <li>Contacto: correo electrónico y teléfono.</li>
                <li>Vida deportiva: inscripción, curso, asistencia, notas y observaciones de los entrenadores.</li>
                <li>Pagos: conceptos, montos y referencias. Los datos de tarjeta o cuenta bancaria los procesa la pasarela de pagos; <strong>esta plataforma no los almacena</strong>.</li>
                <li>Fotografía de perfil (opcional).</li>
                <li>EPS y ARL (opcional): son datos relacionados con la salud y, por ello, <strong>sensibles</strong>. Suministrarlos es facultativo.</li>
              </ul>
            </div>
            <p><strong className="text-neutral-800">Finalidades.</strong> Gestionar la inscripción y la formación deportiva, comunicarse con los acudientes, controlar los pagos, mantener la seguridad de la plataforma y cumplir obligaciones legales. No se venden ni se ceden los datos a terceros con fines comerciales.</p>
            <p><strong className="text-neutral-800">Menores de edad.</strong> Los datos de los estudiantes menores de edad se tratan únicamente con la autorización de su representante legal (padre, madre o acudiente), atendiendo al interés superior del menor y a sus derechos prevalentes, y solo se solicita lo necesario para la formación deportiva.</p>
            <div>
              <strong className="text-neutral-800">Derechos del titular</strong>
              <ul className="list-disc pl-5 mt-1 space-y-1">{DERECHOS.map((d) => <li key={d}>{d}</li>)}</ul>
            </div>
            <p><strong className="text-neutral-800">Cómo ejercerlos.</strong> Mediante solicitud a la administración de la escuela por los canales oficiales. Las consultas y reclamos se atienden en los plazos que establece la ley.</p>
            <p><strong className="text-neutral-800">Seguridad.</strong> Las contraseñas se almacenan cifradas; cada acudiente solo ve la información de sus hijos y cada profesor solo la de sus cursos; la información de los casos disciplinarios solo la consulta el administrador; y las sesiones se cierran automáticamente si una cuenta es suspendida.</p>
            <p><strong className="text-neutral-800">Conservación y cambios.</strong> Los datos se conservan mientras dure la relación con la escuela y los plazos legales aplicables. Si estas políticas cambian de forma sustancial se publicará una nueva versión y se pedirá nuevamente su aceptación.</p>
          </div>
        </section>

        <section className={seccion}>
          <h2 className="text-xl font-bold text-neutral-800 mb-1">2. Normas de uso de la plataforma</h2>
          <p className="text-sm text-neutral-500 mb-5">Al registrarse, toda persona acepta estas normas. Su incumplimiento puede dar lugar a las medidas descritas en la sección 3.</p>
          {error && <p className="text-club-red text-sm">{error}</p>}
          {!data && !error && <p className="text-neutral-400 text-sm">Cargando normas...</p>}
          {porCategoria.map(({ c, lista }) => (
            <div key={c} className="mb-5">
              <h3 className="font-semibold text-neutral-700 mb-2">{CATEGORIAS[c].icono} {CATEGORIAS[c].label}</h3>
              <div className="space-y-2">
                {lista.map((n) => (
                  <div key={n.codigo} className="p-4 bg-stone-50 rounded-xl print:bg-white print:border print:border-stone-200">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="font-semibold text-sm text-neutral-800"><span className="text-club-green mr-2">{n.codigo}</span>{n.titulo}</p>
                      <div className="flex gap-2">
                        <span className={`text-xs font-bold px-3 py-1 rounded-full ${GRAVEDAD[n.gravedad].color}`}>{GRAVEDAD[n.gravedad].label}</span>
                        <span className={`text-xs font-bold px-3 py-1 rounded-full ${TIPOS[n.sancion_sugerida].color}`}>{TIPOS[n.sancion_sugerida].label}</span>
                      </div>
                    </div>
                    <p className="text-xs text-neutral-500 mt-1">{n.descripcion}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>

        <section className={seccion}>
          <h2 className="text-xl font-bold text-neutral-800 mb-4">3. Medidas y procedimiento</h2>
          <div className="space-y-4 text-sm text-neutral-600 leading-relaxed">
            <div className="grid md:grid-cols-3 gap-3">
              {Object.entries(TIPOS).map(([k, t]) => (
                <div key={k} className="p-4 rounded-xl border border-stone-100 bg-stone-50 print:bg-white">
                  <span className={`text-xs font-bold px-3 py-1 rounded-full ${t.color}`}>{t.label}</span>
                  <p className="text-xs text-neutral-500 mt-2">{t.efecto}</p>
                </div>
              ))}
            </div>
            <p><strong className="text-neutral-800">Gradualidad (orientativa).</strong> Las faltas leves se atienden con advertencia; la acumulación de advertencias o una falta grave puede dar lugar a una suspensión temporal (de 7 a 60 días según la gravedad y la reincidencia); una falta muy grave puede dar lugar al bloqueo definitivo y, cuando constituya un delito, a su denuncia ante las autoridades.</p>
            <div>
              <strong className="text-neutral-800">Debido proceso</strong>
              <ol className="list-decimal pl-5 mt-1 space-y-1">
                <li><strong>Solo por normas publicadas:</strong> únicamente se sanciona por incumplir una norma de esta página.</li>
                <li><strong>Notificación:</strong> se avisa por correo la norma, los hechos y la medida (a los acudientes, si la persona es estudiante).</li>
                <li><strong>Descargos:</strong> la persona puede dar su versión de los hechos dentro de los 3 días hábiles siguientes, y se deja constancia.</li>
                <li><strong>Decisión motivada y proporcional:</strong> toda medida registra los hechos, la norma y quién la aplicó.</li>
                <li><strong>Revisión:</strong> si se comprueba un error o la situación se corrige, la medida se revoca y el acceso se restablece de inmediato. Las medidas no se borran: queda su historial.</li>
                <li><strong>Reserva:</strong> el detalle de cada caso solo lo consulta el administrador; el afectado puede ver sus propias medidas.</li>
              </ol>
            </div>
            <p><strong className="text-neutral-800">Contacto.</strong> Para presentar descargos, pedir la revisión de una medida o ejercer sus derechos sobre sus datos, comuníquese con la administración de la escuela por los canales oficiales.</p>
          </div>
        </section>
      </main>
    </div>
  );
}
