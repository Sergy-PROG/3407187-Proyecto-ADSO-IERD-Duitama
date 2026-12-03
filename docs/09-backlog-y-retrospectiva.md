# 09 · Backlog final y retrospectiva

**Criterio 1 de la lista de chequeo** («backlog final con % completado y justificación honesta de lo no alcanzado; retrospectiva de los 4 trimestres») · **Coordina:** Integrante 5

## 1. Cómo se calcula el porcentaje
Cada requisito funcional (`01-requisitos.md`) vale lo mismo. **✔ = 100 %**, **◐ (implementado pero con una parte sin verificar) = 50 %**, **✘ = 0 %**.
Los entregables documentales se valoran por separado: *contenido listo* + *evidencia pendiente que solo el equipo puede aportar*.

## 2. Requisitos funcionales (producto)

| Épica | Requisitos | ✔ | ◐ | ✘ | Avance |
|---|---|:-:|:-:|:-:|---:|
| E1 · Seguridad y acceso | RF-01 a RF-05 | 4 | 1 (RF-04: correo real sin verificar) | 0 | 90 % |
| E2 · Administración de la escuela | RF-06 a RF-09, RF-11, RF-23 | 6 | 0 | 0 | 100 % |
| E3 · Inscripción y pagos | RF-10, RF-12 a RF-16 | 5 | 1 (RF-14: cobro real sin verificar) | 0 | 92 % |
| E4 · Vida deportiva | RF-17 a RF-20 | 4 | 0 | 0 | 100 % |
| E5 · Normas, privacidad y sanciones | RF-21, RF-22 | 2 | 0 | 0 | 100 % |
| E6 · Operación | RF-24, RF-25 | 2 | 0 | 0 | 100 % |
| **Total** | **25** | **23** | **2** | **0** | **96 %** |

## 3. Entregables del proyecto (captura) y de la lista de chequeo

| Entregable | Contenido | Lo que falta y solo el equipo puede aportar | Avance estimado |
|---|---|---|---:|
| 1. Despliegue de la aplicación | Compose de producción, Caddy, guía y variables listos y validados | **Ejecutarlo en un servidor** y anexar evidencia (`11-despliegue.md` §8) | 50 % |
| 2. Requisitos corregidos | Completo (`01`) | Revisión del equipo | 100 % |
| 3. Plan de pruebas | Completo (`02`) + 144 pruebas automáticas | **Ejecutar los 28 casos manuales** y registrar resultados | 85 % |
| 4. Plan de respaldo | Completo (`03`) + ensayo real en local | Repetir el ensayo en el servidor (modo Docker) | 90 % |
| 5. Manual de usuario | Completo (`05`) | **Las capturas reales** (34 indicadas) | 75 % |
| 6. Manual de instalación | Completo (`04`) | Validarlo en una máquina limpia | 95 % |
| 7. Otros | Calidad (`07`), informe (`08`), implantación (`06`), equipo y Git (`10`), este backlog | Retrospectiva y reflexiones personales (sección 5) | 90 % |

## 4. Lo **no alcanzado** y por qué (justificación honesta)

| Elemento | Estado | Justificación | ¿Bloquea la entrega? |
|---|---|---|---|
| Cobro con dinero real | No verificado | Requiere cuenta de comercio aprobada por Wompi y sus llaves (trámite del cliente, no de código). Se entrega el modo simulado y la guía de sandbox | No: la lista de chequeo no lo exige |
| Envío real de correo | No verificado | Se probó el protocolo SMTP contra un servidor de prueba; falta el proveedor y sus credenciales | Sí, conviene resolverlo antes de la sustentación (30 min con Mailtrap) |
| Despliegue en servidor | No ejecutado | Sin servidor ni dominio en el entorno de desarrollo | **Sí** (criterio 7): hay que hacerlo |
| Pruebas E2E de la interfaz | No implementadas | Sin navegador automatizable en el entorno; se cubrieron con casos manuales | No |
| Mensualidades automáticas | No implementadas | Fuera del alcance del MVP; el administrador las crea | No |
| Pantalla para vincular acudiente ↔ estudiante existente | No implementada | El endpoint existe; es una decisión de seguridad que lo haga solo el administrador | No |
| Restablecer la contraseña de un estudiante (por el administrador) | No implementada | Su correo es interno; hoy no hay quien la cambie desde la interfaz | No (propuesta de trabajo para un integrante) |
| Reportes exportables (PDF/Excel) | No implementados | Fuera del alcance del MVP | No |
| Migración de datos de la versión 1 | No implementada | Cambio de esquema de fondo; instalación sobre base nueva | No, si no hay datos reales que conservar |

## 5. Retrospectiva de los cuatro trimestres

> **Esta sección debe escribirla el equipo.** Una retrospectiva es la reflexión de quienes vivieron el proceso; no puede redactarla otra persona ni una herramienta.
> Abajo van las preguntas guía y los **hechos técnicos verificables** de este último ciclo que pueden usar.

### 5.1 Línea de tiempo (completar con las fechas y entregas reales)

| Trimestre | Qué se construyó / entregó | Qué salió bien | Qué fue difícil | Qué cambiaríamos |
|---|---|---|---|---|
| I | `[COMPLETAR POR EL EQUIPO]` | | | |
| II | `[COMPLETAR POR EL EQUIPO]` | | | |
| III | `[COMPLETAR POR EL EQUIPO]` | | | |
| IV | Esquema v2 (usuarios unificados, inscripciones, pagos como obligación + transacciones), acceso por pago, pagos en línea, recuperación por correo, normas y sanciones, calidad y documentación | Las pruebas contra una base real destaparon 18 defectos antes de la entrega | `[COMPLETAR]` | `[COMPLETAR]` |

### 5.2 Aprendizajes técnicos de este ciclo (verificables en el repositorio)
- **Las reglas de negocio importantes van en la base de datos** (cupo, máximo de cursos, sanciones inmutables): se cumplen aunque cambie el código que las usa.
- **Probar contra una base real encuentra errores que un simulacro no ve** (restricciones `CHECK` que devolvían 500, actualizaciones que borraban datos).
- **«Actualizar» debe ser parcial**: no enviar un campo no es lo mismo que borrarlo (perfil y cursos).
- **Seguridad por defecto**: nadie puede registrarse como administrador; el token de recuperación solo viaja por correo; las sesiones se cortan al sancionar.
- **Declarar lo que no se pudo verificar** (Wompi y SMTP reales) es parte de la calidad.

### 5.3 Preguntas guía para la reflexión (cada integrante responde por escrito, 1 página)
1. ¿Qué módulo del sistema fue mi responsabilidad y qué aprendí construyéndolo o revisándolo?
2. ¿Qué error mío o del equipo costó más y cómo lo resolvimos?
3. ¿Cómo trabajamos como equipo? ¿Qué funcionó (revisión cruzada, reuniones) y qué no?
4. ¿Qué haría distinto si empezara hoy?
5. ¿Qué parte del sistema podría explicar hoy sin mirar el código? ¿Cuál aún no?

| Integrante | Reflexión final |
|---|---|
| 1 | `[COMPLETAR]` |
| 2 | `[COMPLETAR]` |
| 3 | `[COMPLETAR]` |
| 4 | `[COMPLETAR]` |
| 5 | `[COMPLETAR]` |

### 5.4 Uso de herramientas de IA (transparencia)
Recomiendo declarar el uso de un asistente de IA en el desarrollo si la institución lo pide o si se usó de forma relevante, y **describirlo con exactitud**: en qué se usó (código, pruebas, documentos), qué verificó y modificó el equipo, y qué errores se encontraron y corrigieron (ver `08`, sección 3).
Texto base, para **ajustar a lo que realmente hicieron**: *«Parte del código, de las pruebas y de la documentación se elaboró con apoyo de un asistente de IA. El equipo lo revisó, lo ejecutó, probó, corrigió defectos y puede explicar cada parte.»* Si alguna frase no es cierta, cámbienla: en la sustentación se les va a preguntar.

## 6. Trabajo propuesto para el siguiente ciclo (priorizado)
1. Desplegar y operar con respaldos (entregable 1).
2. Probar Wompi en sandbox y, si la escuela lo decide, activar cobros reales.
3. Pruebas E2E con Playwright de los recorridos CP-05, CP-08/09 y CP-23.
4. Restablecer la contraseña de estudiantes desde el panel del administrador.
5. Generación mensual automática de cobros y recordatorios de mora por correo.
6. Pantalla para vincular un acudiente a un estudiante existente (solo administrador).
