# 10 · Plan de equipo, GitHub y sustentación

**Criterio 12 de la lista de chequeo** (cada integrante explica el sistema completo) · **Dimensión «Equipo y proceso»** · Cubre: reparto entre 5, organización de commits y guía de sustentación.

## 0. Una regla que protege al equipo

**La evidencia de trabajo en GitHub debe ser real.** No reescriban la historia, no cambien la autoría de commits (`--author`, `filter-branch`, `rebase` para «repartir» commits ajenos), no pongan fechas falsas ni inflen commits con cambios triviales.
Se descubre fácil (las fechas, los mensajes y el contenido no coinciden con lo que la persona sabe explicar), el criterio 12 se evalúa **explicando**, y puede considerarse falta académica.
Lo que sí funciona: **repartir tareas reales** (hay muchas, ver sección 3), que cada quien las haga en su rama, y que otro integrante las revise.

**El código base de este proyecto se generó con apoyo de una herramienta de IA y ustedes lo recibieron ya hecho.** Lo honesto y lo que mejor funciona es: un integrante hace el *commit inicial* de importación con un mensaje transparente (ver 2.4) y, **a partir de ahí**, cada uno aporta con sus tareas (ejecutar, probar, desplegar, documentar, corregir, mejorar) y **aprende su parte lo suficiente para explicarla**. Esa es la verdadera evidencia.

## 1. Reparto en 5 paquetes de trabajo

Cada integrante es **responsable** de un módulo (lo defiende en la sustentación y es el revisor por defecto de sus archivos, ver `.github/CODEOWNERS`) y **revisor cruzado** del módulo de otro.

| # | Rol | Módulo de código que responde | Documentos que responde | Revisa a |
|---|---|---|---|---|
| **1** | Seguridad, autenticación y correo | `authController`, `middleware/`, `limitador`, `correo`, `bootstrap`; páginas `Login` y `ResetPassword` | `04` manual de instalación | 2 |
| **2** | Base de datos, respaldo y datos | `database.sql`, `migraciones/`, `scripts/backup.sh` y `restore.sh`, `seed-demo` | `03` plan de respaldo; MER en `01` §5 | 3 |
| **3** | Pagos, despliegue y CI | `pagos`, `pasarela`, `pagoController`, `docker-compose*`, `Caddyfile`, `ci.yml`; páginas de pago | `06` implantación, `11` despliegue | 4 |
| **4** | Frontend y manual de usuario | `frontend/` (paneles Acudiente/Estudiante/Profesor/Admin, `api.js`) | `05` manual de usuario (capturas) | 5 |
| **5** | Sanciones, calidad y pruebas | `sancionController`, `services/sanciones`, `test/`, página `Normas` | `02` pruebas, `07` calidad, `08` informe, `09` backlog | 1 |

> Rotación: en el ensayo (sección 5) cada uno explica **el módulo de su revisor cruzado** y responde preguntas del resto. Así todos conocen todo el sistema.

## 2. Flujo de Git

### 2.1 Configuración (cada integrante, una vez)
```bash
git config --global user.name  "Nombre Apellido"
git config --global user.email "el-correo-de-su-cuenta-de-GitHub@..."   # si no coincide, GitHub no cuenta sus commits
```
Opcional, para unificar nombres repetidos: un archivo `.mailmap` en la raíz con `Nombre Real <correo@real>  <otro-correo@usado>`.

### 2.2 Ramas
- `main`: **protegida** (Settings → Branches → exigir PR, 1 aprobación y CI en verde). Es lo que se sustenta.
- `develop`: integración.
- Trabajo: `feature/<módulo>-<descripción>`, `fix/<módulo>-<descripción>`, `docs/<documento>-<descripción>`. Ejemplos: `feature/auth-reset-estudiantes`, `docs/manual-usuario-capturas`, `fix/pagos-webhook-checksum`.

### 2.3 Commits (Conventional Commits, pequeños y frecuentes)
`tipo(módulo): qué cambia` — tipos: `feat`, `fix`, `docs`, `test`, `chore`, `ci`, `refactor`.

```
feat(auth): pantalla para que el admin restablezca la clave de un estudiante
docs(manual): agregar capturas C-11 a C-16 de pagos del acudiente
test(pagos): cubrir webhook con firma inválida
fix(frontend): corregir aviso exhaustive-deps en PagosTab
ci: ejecutar npm audit en el workflow
```
Un commit = un cambio con sentido. Mensajes que dicen qué y por qué. Nunca `.env` ni claves.

### 2.3.1 Pull requests
Todo cambio entra por PR (hay plantilla): descripción, módulo, criterio de la lista de chequeo que cubre, cómo se probó. **Lo revisa otro integrante**, que deja comentarios reales (`CODEOWNERS` lo pide solo). Cerrar el PR con «Closes #N» enlaza el issue.

### 2.3.2 Issues y tablero
Un *issue* por tarea (plantilla `Tarea del proyecto`), con responsable, módulo y criterio. Tablero con columnas **Por hacer → En curso → En revisión → Hecho**. Etiquetas: `feature`, `defecto`, `docs`, `tarea`, y una por integrante.

### 2.4 Cómo subir el código que ya existe (sin falsear nada)
```bash
# Un integrante, una sola vez, en la rama develop:
git add -A
git commit -m "chore: importar base del proyecto v2.2 (generada con apoyo de IA; el equipo la revisa, prueba y asume desde este commit)"
git push
```
Desde ahí, **cada uno trabaja sus tareas de la sección 3 en su rama**. No repartan el commit inicial entre varios autores: sería atribuir a alguien código que no escribió.

## 3. Tareas reales de cada integrante (las que **solo ustedes** pueden hacer)

Cada punto es una tarea con valor real para los criterios de la lista de chequeo, y deja commits, PR y evidencia de **su** trabajo.

### Integrante 1 — Seguridad, autenticación y correo
- [ ] Configurar un SMTP real (Mailtrap para la sustentación) y ejecutar CP-05 y CP-06; capturas C-06 a C-09. *(cierra P-02)*
- [ ] Ejecutar CP-01 a CP-04 y registrar el resultado en `02-plan-de-pruebas.md`.
- [ ] **Funcionalidad nueva (recomendada):** que el administrador pueda restablecer la contraseña de un estudiante desde el panel (endpoint + botón + prueba). Hoy el estudiante no puede recuperarla.
- [ ] Probar `reset-admin.cjs` y escribir en el manual de instalación el procedimiento con sus propias palabras.
- [ ] Revisar el módulo de la Integrante 2 (PR de base de datos y respaldos).

### Integrante 2 — Base de datos, respaldo y datos
- [ ] Ejecutar el **ensayo de respaldo y restauración en el servidor con Docker** y anexar la salida en `03` §6 *(cierra parte de P-04)*.
- [ ] Programar el `cron` del respaldo y la copia externa; verificar que existan archivos tras 2 días.
- [ ] Generar el **MER final** (MySQL Workbench / dbdiagram) y la tabla de **integridad referencial**: llaves foráneas, `CHECK` y triggers (consulta abajo) como anexo del informe.
- [ ] Ejecutar `seed-demo.cjs` en el servidor de demostración y entregar las cuentas al equipo.
- [ ] Revisar el módulo del Integrante 3 (pagos).

```sql
-- Llaves foráneas
SELECT table_name, column_name, referenced_table_name, referenced_column_name
FROM information_schema.key_column_usage
WHERE table_schema = 'escuela_futbol' AND referenced_table_name IS NOT NULL ORDER BY 1;
-- Triggers y procedimientos
SELECT trigger_name, event_object_table, action_timing, event_manipulation FROM information_schema.triggers WHERE trigger_schema = 'escuela_futbol';
SELECT routine_name FROM information_schema.routines WHERE routine_schema = 'escuela_futbol';
```

### Integrante 3 — Pagos, despliegue y CI
- [ ] **Desplegar en un servidor con HTTPS** siguiendo `11-despliegue.md` y anexar la evidencia de §8 *(criterio 7)*.
- [ ] Crear la cuenta **sandbox** de Wompi y ejecutar la guía §5: pago aprobado, rechazado y verificación del webhook; capturas C-13 a C-16. *(cierra P-01)*
- [ ] **Vigilar el primer CI en GitHub** (usa MySQL 8; hasta ahora las pruebas corrieron en MariaDB): si algo falla, es tarea de ustedes corregirlo y es una buena evidencia.
- [ ] Proteger la rama `main` y revisar los secretos del repositorio.
- [ ] Revisar el módulo del Integrante 4 (frontend).

### Integrante 4 — Frontend y manual de usuario
- [ ] Tomar **las 34 capturas** del manual con los datos de demostración y reemplazar los recuadros en `05`.
- [ ] Ejecutar los casos de interfaz en Chrome y en un celular (CP-07 a CP-14, CP-25 a CP-27) y reportar lo que falle como *issues*.
- [x] ~~Reemplazar el logo provisional~~ — ya está el logo oficial de IERD Duitama (`frontend/public/logo-ierd.png`, `logo-ierd-transparente.png` y `favicon.png`). Solo falta revisar cómo se ve en cada pantalla (casos CP-26 y CP-27).
- [ ] Corregir con cuidado los 9 avisos de lint `exhaustive-deps` (con prueba manual de cada pantalla).
- [ ] Revisar el módulo del Integrante 5 (sanciones y pruebas).

### Integrante 5 — Sanciones, calidad y pruebas
- [ ] Coordinar la ejecución de los 28 casos manuales y consolidar los resultados en `02` y `08`.
- [ ] **Llevar la página `/normas` a la dirección de la escuela** para que la revisen/aprueben (y a un asesor jurídico si es posible); ajustar las normas desde el panel y subir la versión de las políticas (`config/politicas.cjs`) si cambian de fondo.
- [ ] Ejecutar `npm run test:coverage` en el CI y verificar los umbrales; agregar al menos 3 pruebas nuevas de un riesgo que ustedes identifiquen.
- [ ] Opcional: un recorrido E2E con Playwright (CP-23: suspender a un usuario con sesión abierta).
- [ ] Revisar el módulo del Integrante 1 (autenticación y correo).

### Todos
- [ ] Leer el sistema completo con la guía de la sección 5 y **explicarlo en voz alta** a otro integrante.
- [ ] Escribir su reflexión personal (`09` §5.3) y completar la retrospectiva entre todos (`09` §5.1).

## 4. Cómo mostrar el trabajo de cada uno en la sustentación

| Evidencia | Cómo obtenerla | Qué demuestra |
|---|---|---|
| Resumen de commits por integrante | `scripts/evidencia-git.sh` (commits, líneas y áreas tocadas por persona) | Aportes individuales y las áreas que cada uno conoce |
| Gráfico de contribuciones | GitHub → Insights → **Contributors** | Actividad en el tiempo |
| PR revisados | GitHub → Pull requests → *Closed* (con aprobaciones y comentarios) | Revisión cruzada real |
| Issues cerrados por persona | Tablero del proyecto | Tareas asignadas y completadas |
| CI en verde | GitHub → Actions | Calidad automática |
| Versión sustentada | Etiqueta `v2.2` y *Release* | Versión congelada |
| Documentos con historial | `git log --follow docs/…` | Quién escribió/corrigió cada documento |

## 5. Guía de sustentación (criterio 12): cada uno explica el sistema completo

### 5.1 Recorrido de 10 minutos (cualquier integrante debe poder hacerlo)
1. **Qué es y para quién** (1 min): escuela de fútbol; acudiente, estudiante, profesor, administrador.
2. **Arquitectura** (1 min): React → API Node/Express → MySQL; reglas de negocio en la base; Wompi y correo como servicios externos (`11` §1).
3. **Flujo estrella** (4 min), en vivo con los datos de demostración: acudiente registra un hijo con «+» → el estudiante **no entra** → paga un abono → paga el resto → el estudiante entra y ve sus notas.
4. **Seguridad y privacidad** (2 min): roles, sesiones, recuperación por correo, consentimiento, **sanción** a un usuario con sesión abierta y su efecto inmediato.
5. **Calidad y operación** (2 min): 144 pruebas, cobertura, CI, respaldo/restauración, qué **no** está verificado.

### 5.2 Banco de preguntas con la respuesta clave

| # | Pregunta | Respuesta clave |
|---|---|---|
| 1 | ¿Cómo decide el sistema si un estudiante puede entrar? | Mira su inscripción y los pagos **requeridos para el acceso** (`tipo_pago.requerido_acceso`) en `vista_saldo_pago`. Si falta saldo o está suspendida → 403 `ACCESO_BLOQUEADO` con el mensaje exacto. Se valida en el **servidor** en cada ruta, no solo en la pantalla |
| 2 | ¿Dónde viven las reglas de negocio y por qué ahí? | En la base de datos (triggers, `CHECK`, llaves): se cumplen sin importar qué código escriba. Ej.: cupo, máximo 3 cursos por profesor, sanciones inmutables |
| 3 | Se pagan $30.000 de $80.000, ¿qué pasa? | La transacción aprobada suma; un trigger recalcula el saldo; sigue pendiente y el mensaje dice «faltan $50.000». Al llegar a $0 (y con la matrícula pagada) la inscripción pasa a **activa** |
| 4 | ¿Qué es idempotencia y cómo se logra en pagos? | Que repetir una confirmación o un aviso no acredite dos veces: referencia única y la transacción solo pasa de *pendiente* a un estado final una vez |
| 5 | ¿Qué pasa si Wompi no responde o el webhook no llega? | El pago queda «en proceso» (el usuario no ve error); al volver se consulta a Wompi y cada 10 min corre una **conciliación** |
| 6 | ¿Cómo se evita acreditar un pago ajeno o de otro monto? | Se exige que la referencia coincida y que el monto pagado sea el solicitado; si no, queda en *error*. El webhook se valida con un checksum firmado |
| 7 | ¿Por qué el correo del estudiante es «interno»? | Es un menor sin correo propio: se le asigna `documento@estudiante.escuelafutbol.local`; no recibe correos, los avisos van a sus acudientes |
| 8 | ¿Cómo se protege el restablecimiento de contraseña? | Token aleatorio de 32 bytes, se guarda **solo su hash**, vence en 60 min, sirve una vez, la respuesta es la misma exista o no el correo, límite de 5 solicitudes/15 min y llega **por correo** |
| 9 | ¿Cómo se corta la sesión de un usuario sancionado? | El JWT solo identifica; el middleware consulta el estado y las sanciones vigentes **en cada petición** → 403 `CUENTA_SUSPENDIDA`; el frontend limpia la sesión y muestra el motivo en el login |
| 10 | ¿Por qué las sanciones no se editan ni se borran? | Trazabilidad y debido proceso: un trigger lo impide; solo se complementan con descargos o se **revocan** |
| 11 | ¿Quién sanciona y a quién no? | Solo el administrador; no a sí mismo (trigger) ni se suspende al único administrador activo |
| 12 | ¿Qué datos personales trata y cómo protege a los menores? | Ver `/normas`: identificación, contacto, vida deportiva, pagos (sin datos de tarjeta), foto; EPS es opcional y sensible. Autorización del representante legal; cada acudiente ve solo a sus hijos |
| 13 | ¿Por qué solo los acudientes se registran solos? | Si no, cualquiera se haría administrador (defecto D-01 que se corrigió) |
| 14 | ¿Cómo se evita ver hijos ajenos? | Un middleware comprueba el vínculo en `estudiante_acudiente`; vincular a un estudiante existente solo lo hace el administrador |
| 15 | ¿Cómo funciona el cupo? | Las inscripciones pendientes, activas y suspendidas ocupan cupo; un trigger lo valida al insertar/actualizar; si está lleno → mensaje claro |
| 16 | ¿Qué se respalda, cada cuánto y cómo se verifica? | La base con procedimientos y triggers, a diario; el script verifica integridad y contenido, crea SHA-256 y se ensaya la restauración (RPO 24 h) |
| 17 | ¿Qué mide la cobertura y cuánto tienen? | El % de código que ejecutan las pruebas: 89,4 % de líneas. No prueba que no haya errores |
| 18 | Cuenten un defecto que encontraron | Ej. D-03: guardar el perfil borraba la fecha de nacimiento (se reprodujo, se corrigió con actualización parcial y una prueba) |
| 19 | ¿Qué NO funciona o no está verificado? | Cobro real con Wompi, envío real de correo, pruebas E2E y el despliegue (hasta que lo ejecuten) — está en `08` §4 |
| 20 | ¿Cómo separan la configuración por ambiente? | `.env` (desarrollo) y `.env.production` (producción) fuera de Git; `docker-compose.yml` vs `docker-compose.prod.yml` (sin puertos publicados, HTTPS, token nunca en la respuesta) |
| 21 | ¿Qué riesgo tiene JWT y cómo lo mitigan? | No se revoca solo; se mitiga verificando el estado de la cuenta en cada petición |
| 22 | ¿Cómo se conecta el frontend con el backend? | Un único cliente (`services/api.js`) con manejo de errores por `code`, cierre de sesión automático al detectar suspensión y `VITE_API_URL` fijada al compilar |
| 23 | ¿Por qué `React.lazy`? | Carga cada pantalla al visitarla: el paquete inicial bajó de 582 kB a 191 kB |
| 24 | ¿Qué sigue en el proyecto? | Mensualidades automáticas, E2E, restablecer la clave de estudiantes, pantalla de vinculación, Redis para el limitador (`09` §6) |
| 25 | ¿Qué hizo **usted** en este proyecto? | Cada uno responde con sus tareas de la sección 3 y sus commits (`evidencia-git.sh`) |

### 5.3 Ensayo (D-2)
Ronda 1: cada integrante da el recorrido de 10 minutos. Ronda 2: el docente simulado (otro integrante) hace 5 preguntas al azar del banco a cada uno, **incluidas las de módulos que no son suyos**. Ronda 3: demostración en vivo con una falla provocada (p. ej. suspender una cuenta con sesión abierta) y explicar qué ocurre.
Quien no pueda responder una pregunta vuelve al código de ese módulo y se lo explica el responsable: ese es el objetivo.
