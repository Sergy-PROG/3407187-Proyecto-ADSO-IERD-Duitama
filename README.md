# Escuela de Fútbol IERD Duitama

Plataforma web para gestionar una escuela de fútbol: inscripción de estudiantes por sus
acudientes, **pagos en línea con control de acceso**, cursos, horarios, asistencia, notas,
observaciones y noticias.

| Capa | Tecnología |
|---|---|
| Base de datos | MySQL 8 (tablas, vistas, procedimientos y triggers con las reglas de negocio) |
| Backend | Node 20 + Express 5, `mysql2` (sin ORM), JWT, bcrypt |
| Frontend | React + Vite + Tailwind |
| Pagos | Wompi (Colombia) o modo simulado |
| Despliegue | Docker Compose · CI con GitHub Actions |

## Roles

`administrador` · `profesor` · `estudiante` · `acudiente` (columna `usuario.rol`, una sola tabla de usuarios).

- **Acudiente**: es el **único que se registra por su cuenta** (acepta normas y política de privacidad); agrega a sus hijos con el botón **«+»**, elige a cuál ver y **paga** su inscripción y matrícula.
- **Estudiante**: entra solo cuando su inscripción y matrícula están pagadas.
- **Profesor**: toma asistencia, califica y escribe observaciones **solo de sus cursos**.
- **Administrador**: categorías, cursos (mixtos), profesores, canchas, horarios, cobros, valores de pago, noticias y el módulo de **normas y sanciones** (exclusivo). Crea a los profesores y a otros administradores.

## Inicio rápido con Docker

```bash
cp .env.example .env        # edita las contraseñas, JWT_SECRET y ADMIN_*
docker compose up --build
```

- Aplicación: http://localhost:8080 · API: http://localhost:5000/api/health
- El primer administrador se crea solo con `ADMIN_EMAIL` / `ADMIN_PASSWORD` del `.env`, **pero únicamente si todavía no existe ningún administrador** en la base (ver *Problemas frecuentes*).
- MySQL queda en `localhost:3307` (DBeaver/Workbench) con el usuario de `DB_USER`.
- `database.sql` se importa **solo la primera vez**. Si lo cambias: `docker compose down -v && docker compose up --build` (borra los datos).
- Si un puerto está ocupado, cámbialo en `.env` (`DB_PORT_HOST`, `BACKEND_PORT`, `FRONTEND_PORT`).

## Sin Docker

```bash
# 1) Base de datos: ejecuta backend/database.sql completo (DBeaver/Workbench/consola)

# 2) Backend
cd backend && cp .env.example .env     # completa DB_* y JWT_SECRET
npm install
node scripts/crear-admin.cjs "Tu Nombre" tu@correo.com tuClave123 masculino
npm run dev                            # http://localhost:5000

# 3) Frontend
cd ../frontend && cp .env.example .env
npm install --legacy-peer-deps
npm run dev                            # http://localhost:5173
```

## Cómo funcionan los pagos y el acceso

1. El acudiente registra a su hijo (**«+»**): se crea el estudiante, queda vinculado a él y su
   inscripción queda en **`pendiente`** (reservando cupo). Se generan los cobros de los conceptos
   marcados como *requeridos para el acceso* (por defecto **inscripción** y **matrícula**).
2. El acudiente paga desde la pestaña **Pagos** del hijo seleccionado, **el total o un abono**.
   La matrícula solo se puede pagar cuando la inscripción está completa.
3. El sistema calcula el saldo de cada cobro (`vista_saldo_pago`): *pagado = suma de abonos aprobados*.
   Mientras falte dinero el hijo **no entra**, y el mensaje dice exactamente qué falta:
   - «Falta pagar la inscripción ($80.000).»
   - «De la inscripción se han pagado $30.000; faltan $50.000.»
   - «Inscripción pagada ✓. Falta pagar la matrícula ($150.000).»
4. Cuando todo lo requerido llega a $0, un **trigger** pasa la inscripción a **`activa`** y el
   estudiante puede entrar. Un cobro **vencido** la pasa a `suspendida` (mora) hasta que se pague.

El acudiente **siempre** puede entrar (necesita entrar para pagar); lo que se bloquea es la
información del hijo y el login del propio estudiante. El bloqueo lo hace **el backend**
(middleware `accesoEstudiante`), no solo la pantalla.

Los valores (`valor_base`), cuáles son requeridos y su orden se editan en el panel del
administrador → **Conceptos de pago**. Los de ejemplo son $80.000 y $150.000.

### Pasarela de pagos

| Modo | `PASARELA_MODO` | Qué hace |
|---|---|---|
| Simulado (defecto) | `simulado` | **No mueve dinero.** Lleva a una pantalla propia con «Aprobar / Rechazar». Para desarrollo y demostraciones. |
| Wompi | `wompi` | Checkout alojado de Wompi. El dinero y los datos de pago los maneja Wompi; este sistema nunca los toca. |

Para cobrar de verdad con Wompi:

1. Crea una cuenta de comercio en Wompi y obtén las llaves (empieza con las de **sandbox**: `pub_test_...`).
2. En `.env`: `PASARELA_MODO=wompi`, `WOMPI_PUBLIC_KEY`, `WOMPI_INTEGRITY_SECRET`, `WOMPI_EVENTS_SECRET` (y `WOMPI_ENV=production` con llaves de producción).
3. (Opcional pero recomendado) En el panel de Wompi, configura la URL de eventos: `https://TU-DOMINIO/api/pagos/webhook/wompi`. Debe ser pública (Wompi no puede llamar a `localhost`; en desarrollo usa un túnel tipo ngrok).
4. `FRONTEND_URL` debe ser la URL pública del frontend: a ella vuelve el usuario después de pagar.

Al volver del checkout el backend **consulta directamente a Wompi** el estado de la transacción, así que
el pago se confirma aunque el webhook no llegue. Los pagos son **idempotentes** (repetir una
confirmación no acredita dos veces) y se valida que el monto pagado sea el solicitado.

> **Verificado vs. no verificado.** La firma de integridad del checkout coincide con el ejemplo
> oficial de la documentación de Wompi (hay una prueba). La lógica de pagos, abonos, webhook, mora y
> acceso está cubierta por pruebas de integración contra una base de datos real. **No** se pudo probar
> contra los servidores reales de Wompi (ni su sandbox): el checksum de eventos está implementado según
> la documentación pero sin un vector oficial, y la consulta `GET /transactions/{id}` tampoco se ejercitó
> contra Wompi. **Prueba un pago completo en el sandbox antes de cobrar dinero real.**

## Reglas de negocio (en la base de datos)

| Regla | Dónde |
|---|---|
| Un curso no admite más inscripciones que su cupo (el cupo se reserva al inscribir) | trigger `trg_cupo_*` |
| Un profesor no puede tener más de 3 cursos | trigger `trg_max_grupos_*` |
| No se inactiva a un profesor con cursos asignados | trigger `trg_profesor_inactivo` |
| Calificación entre 0 y 10; montos mayores a 0; rangos de edad válidos | `CHECK` |
| Una obligación se marca pagada al sumar sus abonos aprobados | `sp_recalcular_pago` + `trg_tx_*` |
| La inscripción pasa a activa/suspendida según sus pagos | `sp_actualizar_estado_inscripcion` + `trg_pago_*` |

Los cursos son **mixtos** (ya no existe la regla de género).

## Base de datos (v2.2)

Cambios respecto a la versión anterior: usuarios unificados en `usuario` (sin tablas por rol);
`inscripcion` reemplaza a `estudiante.curso_id` y fusiona «Inscripcion» + «matricula» (guardaban lo
mismo); asistencia en encabezado + detalle; notas por especialidad sobre la inscripción; canchas
(`campo`); rangos de `desempeno`; `observacion`; publicaciones con vigencia y adjuntos; pagos como
**obligación + transacciones**.

No hay migración automática desde el esquema anterior: instala `backend/database.sql` en una base nueva.
Si tu base ya estaba creada con una versión previa de este script, aplica además `backend/migraciones/001-foto-mediumtext.sql` (ver *Problemas frecuentes*).

## Problemas frecuentes

**No puedo entrar como administrador aunque puse `ADMIN_EMAIL` y `ADMIN_PASSWORD` en el `.env`.**
Esas variables solo crean el administrador cuando **no existe ninguno** en la base; si ya había uno (de pruebas
anteriores), se ignoran y el backend lo avisa al arrancar (*«ADMIN_EMAIL/ADMIN_PASSWORD ignorados…»*). Además
el `.env` solo se lee al arrancar: reinicia el backend después de editarlo. Para fijar la clave (o crear el
administrador si el correo no existe):

```bash
cd backend && node scripts/reset-admin.cjs admin@escuela.com NuevaClave123
# con Docker:
docker compose exec backend node scripts/reset-admin.cjs admin@escuela.com NuevaClave123
```

Para ver qué administradores hay: `SELECT id, nombre, email, estado FROM usuario WHERE rol = 'administrador';`

**Error al guardar la foto de perfil.**
La versión anterior de `database.sql` guardaba la foto en `VARCHAR(255)` y una imagen no cabe. Si tu base ya
estaba creada, ejecútala una vez: `backend/migraciones/001-foto-mediumtext.sql` (con Docker:
`docker compose exec -T db mysql -uroot -p"$DB_ROOT_PASSWORD" escuela_futbol < backend/migraciones/001-foto-mediumtext.sql`).
Desde la pantalla de perfil la foto se reduce sola a 256×256 (≈30 KB) antes de enviarse, y el servidor rechaza con un
mensaje claro las que superen ≈220 KB o no sean JPG/PNG/WebP.

## Pruebas y CI

```bash
cd backend
# Base de pruebas (SE BORRAN sus datos): el nombre debe terminar en _test
sed 's/escuela_futbol/escuela_futbol_test/g' database.sql | mysql -uroot -p
DB_NAME=escuela_futbol_test DB_USER=root DB_PASSWORD=... npm run test:coverage
npm run lint
```

Son **144 pruebas** en 11 suites (cobertura de líneas 89 %, con umbrales en el CI). La suite recorre el flujo completo contra la base real (registro → «+» hijo → login bloqueado →
abonos → pago completo → acceso → notas/asistencia → webhook → mora → noticias → horarios) y las
reglas de los triggers. `.github/workflows/ci.yml` ejecuta en cada push/PR a `main` y `develop`:
backend (lint + pruebas con un servicio MySQL), frontend (lint + build) y que las imágenes Docker compilen.

## API (resumen)

`/api/auth` · `/api/usuarios` · `/api/profesores` · `/api/categorias` · `/api/campos` · `/api/tipos-pago` ·
`/api/cursos` (`/disponibles?edad=`) · `/api/estudiantes` · `/api/acudientes/hijos` · `/api/notas` ·
`/api/asistencias` · `/api/observaciones` · `/api/horarios` · `/api/noticias` (lectura pública) ·
`/api/normas` (lectura pública) · `/api/sanciones` (solo administrador) ·
`/api/pagos` (`/:id/checkout`, `/:id/manual`, `/confirmar`, `/transaccion/:ref`, `/webhook/wompi`).

## Normas, privacidad y sanciones

- Página pública **`/normas`**: política de tratamiento de datos personales, 12 normas de uso (privacidad, seguridad, pagos, convivencia) y el procedimiento de medidas. **Es un borrador** que la dirección de la escuela (y un asesor jurídico) debe revisar y aprobar.
- Módulo **Sanciones** (solo administrador): advertencia, suspensión temporal o bloqueo definitivo. Rige **de inmediato** (corta la sesión abierta), avisa por correo, permite registrar descargos y **revocar**; nada se edita ni se borra (trazabilidad). Reglas en triggers: nadie se sanciona a sí mismo y no se suspende al único administrador activo.
- Al registrarse, el acudiente acepta las normas (se guarda versión y fecha); para registrar a un hijo autoriza el tratamiento de los datos del menor.

## Recuperar contraseña

«¿Olvidaste tu contraseña?» envía un **correo** con un enlace de un solo uso (60 min) a `/restablecer-contrasena`; al guardar, redirige al inicio de sesión. Requiere `SMTP_*` (ver `.env.example`); para demostrar **sin** correo: `EXPOSE_RESET_TOKEN=true` (solo desarrollo).

## Respaldo y datos de demostración

> Si aparece *«Permission denied»* (Windows/Git no conservan el permiso de ejecución): `chmod +x scripts/*.sh`, o ejecute el script con `bash scripts/backup.sh`. En Windows use Git Bash o WSL.

```bash
scripts/backup.sh                              # respaldo verificado (Docker o MODO=local)
scripts/restore.sh backups/<archivo>.sql.gz    # restaura (pide confirmación; DB_DESTINO=otra para ensayar)
node backend/scripts/seed-demo.cjs             # datos de demostración (clave de las cuentas: Demo2026!)
```

## Producción

`docker-compose.prod.yml` + `Caddyfile` (HTTPS automático) + `.env.production.example`: ver [`docs/11-despliegue.md`](docs/11-despliegue.md).

## Documentación

Entregables del proyecto, plan de pruebas, respaldo, manuales, implantación, calidad, backlog y plan del equipo: carpeta [`docs/`](docs/README.md) (con el mapa a la lista de chequeo).

## Seguridad y límites conocidos

- Contraseñas con bcrypt (mínimo 8 caracteres); sesión JWT verificada **contra el estado de la cuenta en cada petición**; el token de recuperación se guarda como hash.
- Límite de intentos en login y «olvidé mi contraseña» (**por proceso**: con varias réplicas habría que usar Redis).
- Un acudiente **no** puede vincularse a un estudiante existente por su documento (evita acceder a niños ajenos): lo hace el administrador (`POST /api/acudientes/vincular`; aún sin pantalla).
- **No verificado en el entorno de desarrollo:** cobro real con Wompi, envío real de correo, despliegue en servidor y pruebas automáticas de la interfaz (ver `docs/08-informe-verificacion-calidad.md`).
- Las mensualidades no se generan automáticamente: el administrador crea los cobros.

## Estructura

```
backend/   API (config, controllers, middleware, routes, services, utils, test) + database.sql
frontend/  React (pages por rol, components, services/api.js, utils)
docker-compose.yml · .env.example · .github/workflows/ci.yml
```
