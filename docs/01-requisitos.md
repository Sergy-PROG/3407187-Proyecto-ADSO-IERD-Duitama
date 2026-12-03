# 01 · Documentación de requisitos (ajustada a la realidad actual)

**Proyecto:** Escuela de Fútbol IERD Duitama · **Versión:** 2.2 · **Fecha:** noviembre de 2026
**Entregable:** *Documentación de requisitos corregida y ajustada a la realidad actual de la aplicación* (captura, punto 2).

> **Cómo leer este documento.** Describe lo que el sistema **hace hoy**, verificado contra el código y las pruebas.
> Lo que no se alcanzó está declarado en la sección 6 y en el backlog (`09-backlog-y-retrospectiva.md`).
> Los estados son: ✔ implementado y probado · ◐ implementado, con una parte que no se pudo verificar · ✘ no implementado.

## 1. Alcance y actores

Plataforma web para administrar una escuela de fútbol: el **acudiente** inscribe a sus hijos y **paga en línea**; el estudiante
accede a su información **solo cuando su inscripción y matrícula están pagadas**; el profesor registra asistencia, notas y
observaciones de sus cursos; el administrador gestiona la escuela y **sanciona** a quienes incumplan las normas de uso y de privacidad.

| Actor | Cómo obtiene su cuenta | Qué puede hacer |
|---|---|---|
| **Acudiente** | Se registra él mismo (acepta normas y política de privacidad) | Registrar hijos («+»), pagar, ver notas/asistencia/horario/observaciones de sus hijos |
| **Estudiante** | Lo registra su acudiente o el administrador | Ver su propia información (si su acceso está activo) |
| **Profesor** | Lo crea un administrador | Asistencia, notas y observaciones **solo de sus cursos** |
| **Administrador** | Lo crea otro administrador (el primero, por configuración) | Todo lo anterior + catálogos, cobros, noticias, **sanciones y normas** |

## 2. Requisitos funcionales

| ID | Requisito | Rol | Estado | Dónde (pantalla / API) | Verificado por |
|---|---|---|---|---|---|
| RF-01 | Registro de acudientes con aceptación obligatoria de las normas y la política de privacidad (se guarda versión y fecha) | Público | ✔ | Login → Registro · `POST /api/auth/register` | `flujo`, `sanciones` |
| RF-02 | Inicio y cierre de sesión con JWT; límite de 10 intentos por 15 min | Todos | ✔ | Login · `POST /api/auth/login` | `flujo`, `reset` |
| RF-03 | Control de acceso por rol en frontend **y** backend (cada ruta valida el rol) | Todos | ✔ | Middleware `adminOnly`, `profesorOnly`, `acudienteOnly`, `propietarioOStaff` | `flujo`, `admin-crud`, `sanciones` |
| RF-04 | Recuperación de contraseña: se envía por **correo** un enlace de un solo uso (60 min) que lleva a la pantalla para elegirla | Público | ◐ | Login → «¿Olvidaste tu contraseña?» · `/restablecer-contrasena` | `reset`, `correo` (SMTP simulado) |
| RF-05 | Perfil: apodo, teléfono y foto (se reduce a 256×256) con historial de fotos | Todos | ✔ | Modal «Mi perfil» · `PUT /api/auth/profile` | `perfil` |
| RF-06 | Crear administradores y profesores; listar usuarios (sin exponer contraseñas); política única de contraseña (≥ 8) | Admin | ✔ | Admin → Usuarios / Profesores | `admin-crud` |
| RF-07 | Catálogos: categorías (rango de edad), especialidades, canchas, tipos de pago, desempeños | Admin | ✔ | Admin → Categorías, Canchas, Pagos | `admin-crud` |
| RF-08 | Cursos **mixtos** con cupo y profesor; máximo 3 cursos por profesor | Admin | ✔ | Admin → Cursos · `/api/cursos` | `admin-crud`, `flujo` |
| RF-09 | Horarios por curso en una cancha; excepciones (cancelar / reprogramar) | Admin | ✔ | Admin → Horarios | `admin-crud` |
| RF-10 | El acudiente registra a sus hijos con el botón **«+»**: curso según la edad, costo a pagar a la vista y autorización de datos del menor | Acudiente | ✔ | Panel acudiente · `POST /api/acudientes/hijos` | `flujo`, `sanciones` |
| RF-11 | El administrador crea/edita/elimina estudiantes y vincula acudientes | Admin | ✔ | Admin → Estudiantes · `/api/estudiantes`, `/api/acudientes/vincular` | `admin-crud` |
| RF-12 | Inscripción con cupo reservado y estados: pendiente, activa, suspendida, finalizada, retirada | Sistema | ✔ | Triggers `trg_cupo_*`, `sp_actualizar_estado_inscripcion` | `flujo` |
| RF-13 | Cobros (inscripción, matrícula, mensualidad, uniforme), **abonos** y saldo por cobro; matrícula solo tras la inscripción | Acudiente / Admin | ✔ | Pestaña «Pagos» · `vista_saldo_pago` | `flujo` |
| RF-14 | Pago en línea: checkout de Wompi o modo simulado; confirmación al volver, webhook firmado y conciliación periódica; idempotente | Acudiente | ◐ | `/pago-simulado`, `/pago/resultado` · `/api/pagos/*` | `pagos-wompi`, `pasarela`, `flujo` |
| RF-15 | Acceso del estudiante condicionado al pago, con **mensaje exacto** de lo que falta; mora automática | Estudiante | ✔ | Login · `accesoEstudiante` · `marcarVencidos` | `acceso`, `flujo` |
| RF-16 | El administrador registra pagos recibidos fuera de línea (efectivo, consignación) | Admin | ✔ | Admin → Pagos · `POST /api/pagos/:id/manual` | `flujo`, `pagos-wompi` |
| RF-17 | Asistencia por sesión (registrar y corregir) | Profesor / Admin | ✔ | Pestaña Asistencia · `POST /api/asistencias` | `flujo` |
| RF-18 | Notas por especialidad con desempeño calculado | Profesor / Admin | ✔ | Pestaña Notas · `POST /api/notas` | `flujo` |
| RF-19 | Observaciones con gravedad (leve, moderada, grave); las ve el acudiente | Profesor / Admin | ✔ | Pestaña «Observaciones» (profesor y admin) · `/api/observaciones` | `flujo` + manual (CP-28) |
| RF-20 | Noticias con vigencia y adjuntos; lectura pública | Admin / Público | ✔ | Admin → Noticias · `/` | `admin-crud`, `flujo` |
| RF-21 | Página pública **«Normas y privacidad»** y gestión de las normas (crear, editar, desactivar) | Público / Admin | ✔ | `/normas` · Admin → Sanciones → Normas | `sanciones` |
| RF-22 | **Sanciones**: aplicar (advertencia, suspensión temporal, bloqueo), complementar con descargos, revocar, historial; **corta la sesión abierta**; avisa por correo | Admin | ✔ | Admin → Sanciones · `/api/sanciones` | `sanciones` |
| RF-23 | Panel de resumen del administrador (totales, pagos vencidos, sanciones vigentes) | Admin | ✔ | Admin → Resumen | — (manual) |
| RF-24 | Respaldo y restauración verificados de la base de datos | Operación | ✔ | `scripts/backup.sh`, `scripts/restore.sh` | ensayo real (ver plan de respaldo) |
| RF-25 | Datos de demostración para pruebas y sustentación | Operación | ✔ | `backend/scripts/seed-demo.cjs` | `seed` |

## 3. Reglas de negocio

| Regla | Dónde se aplica | Verificada por |
|---|---|---|
| **RN-001** Un curso no admite más inscripciones que su cupo (el cupo se reserva al inscribir) | Trigger `trg_cupo_*` | `flujo`, `admin-crud` |
| **RN-003** Un profesor no puede tener más de 3 cursos | Trigger `trg_max_grupos_*` | `admin-crud` |
| **RN-004** No se inactiva a un profesor con cursos asignados | Trigger `trg_profesor_inactivo` | `admin-crud` |
| El estudiante no accede hasta pagar inscripción y matrícula; la matrícula solo se paga después de la inscripción | `services/acceso.cjs`, `services/pagos.cjs` | `acceso`, `flujo` |
| Un cobro vencido suspende la inscripción hasta que se pague | Trigger `trg_pago_*`, `marcarVencidos` | `flujo` |
| Una transacción solo acredita si Wompi la aprobó **y** el monto coincide; no se acredita dos veces | `services/pagos.cjs` | `pagos-wompi` |
| **RN-007** Un administrador no puede sancionarse a sí mismo; no se suspende al único administrador activo | Trigger `trg_sancion_autosancion` + controlador | `sanciones` |
| **RN-008** Una sanción no se edita ni se reactiva: solo se complementa con descargos o se revoca | Trigger `trg_sancion_inmutable` | `sanciones` |
| Una sanción exige norma activa y hechos concretos (≥ 20 caracteres); la suspensión, duración de 1 a 365 días | `sancionController` | `sanciones` |
| Los datos de un menor se registran solo con la autorización de su representante legal | `acudienteController` | `sanciones` |
| Solo los acudientes se registran por su cuenta | `authController` | `flujo` |

## 4. Requisitos no funcionales

| Categoría | Requisito | Cómo se cumple | Evidencia |
|---|---|---|---|
| Seguridad | Contraseñas cifradas; sesión firmada; rutas protegidas por rol | bcrypt, JWT, middleware | `flujo`, `admin-crud` |
| Seguridad | Protección contra adivinar contraseñas y bombardeo de correos | Limitador de intentos (10 login / 5 olvido por 15 min) | `reset` |
| Seguridad | El token de recuperación no se expone ni se guarda en claro (solo su hash); la respuesta no revela qué correos existen | `authController` | `reset` |
| Seguridad | Sesiones se cortan al suspender o inactivar una cuenta | `authMiddleware` consulta el estado en cada petición | `sanciones` |
| Privacidad | Consentimiento informado; datos de menores con autorización; tarjeta/cuenta nunca se almacenan (las procesa Wompi) | `usuario.politicas_*`, página `/normas` | `sanciones` |
| Integridad | Llaves foráneas, `CHECK` y triggers en la base de datos | `database.sql` (24 tablas/vistas, 11 triggers, 2 procedimientos) | `flujo`, `admin-crud` |
| Fiabilidad | Los errores de reglas de negocio y de validación devuelven un mensaje claro (400/409), no un 500 | `utils/dbErrors.cjs` | `admin-crud` |
| Fiabilidad | Si la pasarela no responde, el pago queda «en proceso» y se concilia solo | `confirmarPago`, `reconciliarPendientes` | `pagos-wompi` |
| Mantenibilidad | Código con lint sin errores y pruebas automáticas (144) | ESLint, Jest | CI |
| Portabilidad | Se levanta igual en cualquier máquina con Docker; configuración por variables de entorno | `docker-compose*.yml`, `.env.example` | CI (compose válido) |
| Rendimiento | Carga inicial ligera: paquete principal de 191 kB (63 kB comprimido), pantallas con carga diferida | Vite, `React.lazy` | `npm run build` |
| Recuperabilidad | Respaldo diario verificado y ensayo de restauración | `scripts/backup.sh`, `restore.sh` | `03-plan-de-respaldo.md` |

## 5. Modelo de datos (24 tablas y vistas · 11 triggers · 2 procedimientos)

```mermaid
erDiagram
    usuario ||--o{ inscripcion : "estudiante"
    usuario ||--o{ estudiante_acudiente : "acudiente/estudiante"
    usuario ||--o{ curso : "profesor"
    usuario ||--o{ sancion : "sancionado"
    usuario ||--o{ historial_foto : tiene
    categoria ||--o{ curso : agrupa
    curso ||--o{ inscripcion : tiene
    curso ||--o{ horario : tiene
    campo ||--o{ horario : "se juega en"
    horario ||--o{ horario_excepcion : modifica
    inscripcion ||--o{ pago : genera
    tipo_pago ||--o{ pago : "concepto"
    pago ||--o{ transaccion_pago : "abonos"
    inscripcion ||--o{ nota : recibe
    especialidad ||--o{ nota : evalua
    curso ||--o{ asistencia : registra
    asistencia ||--o{ detalle_asistencia : detalla
    inscripcion ||--o{ detalle_asistencia : asiste
    usuario ||--o{ observacion : "sobre estudiante"
    usuario ||--o{ publicacion : escribe
    publicacion ||--o{ recurso_publicacion : adjunta
    norma ||--o{ sancion : "se incumple"
```

Además: `especialidad` ⟷ `profesor_especialidad` ⟷ `usuario` (especialidades del profesor), `desempeno` (rangos de calificación) y la vista `vista_saldo_pago`
(total, pagado y falta de cada cobro). Los roles son un campo de `usuario` (`administrador`, `profesor`, `estudiante`, `acudiente`).

## 6. Fuera de alcance o no implementado (declarado)

| Elemento | Estado | Motivo / plan |
|---|---|---|
| Cobro con dinero **real** | ◐ | El código está listo, pero requiere una cuenta de comercio aprobada por Wompi y sus llaves de producción (trámite del cliente) |
| Envío real de correos | ◐ | Implementado por SMTP y probado contra un servidor SMTP de prueba; falta configurar el proveedor (`SMTP_*`) y verificar la bandeja |
| Mensualidades automáticas | ✘ | El administrador las crea manualmente; la generación mensual queda para la siguiente versión |
| Pantalla para vincular un acudiente a un estudiante existente | ✘ | Existe el endpoint (`POST /api/acudientes/vincular`) pero no la pantalla; es una decisión de seguridad que lo haga solo el administrador |
| Pruebas automáticas de la interfaz (E2E) | ✘ | Se cubren con los casos manuales de `02-plan-de-pruebas.md` |
| Reportes exportables (PDF/Excel) | ✘ | No estaba en el alcance del MVP |
| Recuperación de contraseña de los **estudiantes** | ✘ | Su correo es interno; el administrador o el acudiente gestionan su acceso |
| Limitador de intentos compartido entre varias réplicas | ✘ | Hoy es por proceso; requeriría Redis |

## 7. Cambios respecto a la documentación anterior

- Los usuarios se **unificaron** en una sola tabla `usuario` con campo `rol` (antes, una tabla por rol).
- `inscripcion` reemplaza a `estudiante.curso_id`; los cursos dejaron de tener género (**mixtos**).
- Los pagos pasaron de un registro simple a **obligación + transacciones** (abonos), con `vista_saldo_pago`.
- Nuevos módulos: acceso condicionado al pago, pagos en línea, recuperación por correo, **normas y sanciones**, consentimiento de datos.
- Se eliminaron los logros de estudiantes (no estaban en el modelo vigente) y el autoregistro de profesores y administradores (riesgo de seguridad).
