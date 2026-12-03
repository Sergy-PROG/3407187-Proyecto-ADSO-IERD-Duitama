# Documentación del proyecto

Mapa entre lo que exige la **lista de chequeo del Trimestre IV** y la **captura de entregables** y los documentos de esta carpeta.

## Entregables del proyecto (captura)

| # | Entregable | Documento | Estado |
|---|---|---|---|
| 1 | Despliegue de la aplicación | [`11-despliegue.md`](11-despliegue.md) + `docker-compose.prod.yml`, `Caddyfile`, `.env.production.example` | Preparado; **falta ejecutarlo en un servidor** |
| 2 | Documentación de requisitos corregida y ajustada a la realidad | [`01-requisitos.md`](01-requisitos.md) | Completo |
| 3 | Plan de pruebas | [`02-plan-de-pruebas.md`](02-plan-de-pruebas.md) | Completo; **falta ejecutar los casos manuales** |
| 4 | Plan de respaldo | [`03-plan-de-respaldo.md`](03-plan-de-respaldo.md) + `scripts/backup.sh`, `restore.sh` | Completo; ensayo real en local |
| 5 | Manual de usuario | [`05-manual-de-usuario.md`](05-manual-de-usuario.md) | Completo; **faltan las capturas reales** |
| 6 | Manual de instalación | [`04-manual-de-instalacion.md`](04-manual-de-instalacion.md) | Completo |
| 7 | Otros | `06`, `07`, `08`, `09`, `10` | Ver abajo |

## Criterios de la lista de chequeo

| # | Criterio | Dónde se cubre | Qué falta (del equipo) |
|---|---|---|---|
| 1 | Backlog final con % y justificación; retrospectiva de los 4 trimestres | [`09`](09-backlog-y-retrospectiva.md) | **Escribir la retrospectiva y las reflexiones** |
| 2 | Plan de implantación (secuencia, responsables, criterios de éxito) | [`06`](06-plan-de-implantacion.md) | — |
| 3 | Sistema integrado sin errores críticos | 144 pruebas contra base real, CI | Ejecutar los casos manuales de interfaz |
| 4 | Manejo de errores e integridad referencial completa | `backend/utils/`, `database.sql` (FK, CHECK, triggers); [`01`](01-requisitos.md) §4–5, [`08`](08-informe-verificacion-calidad.md) | MER final y tabla de integridad (tarea del Integrante 2) |
| 5 | Roles y permisos (frontend y backend); código limpio | `backend/middleware/auth.cjs`, pruebas `flujo`/`admin-crud`/`sanciones`, ESLint | — |
| 6 | IoT / aplicación móvil | **No aplica** (aplicación web responsive) | — |
| 7 | Desplegado fuera del entorno local; configuración por ambiente | [`11`](11-despliegue.md) | **Desplegar y anexar evidencia** |
| 8 | Manual de instalación + manual de usuario con capturas reales | [`04`](04-manual-de-instalacion.md), [`05`](05-manual-de-usuario.md) | **Capturas reales** |
| 9 | Estrategia de copias de seguridad (y migración de datos) | [`03`](03-plan-de-respaldo.md) | Ensayo en el servidor |
| 10 | Plan de aseguramiento de calidad (estándares, métricas, análisis estático) | [`07`](07-plan-de-calidad.md) | — |
| 11 | Informe final de verificación de calidad | [`08`](08-informe-verificacion-calidad.md) | Actualizar con la ejecución de los casos manuales |
| 12 | Cada integrante explica el sistema completo; reflexión final | [`10`](10-plan-de-equipo-y-git.md) §5 | **Ensayar la sustentación** |

## Orden de lectura recomendado
`10` (reparto y plan) → `01` (qué hace el sistema) → `04` (cómo instalarlo) → `05` (cómo se usa) → `02`/`07`/`08` (calidad) → `03` (respaldo) → `11`/`06` (despliegue e implantación) → `09` (backlog).
