# 08 · Informe final de verificación de calidad

**Criterio 11 de la lista de chequeo** («informe de verificación con pruebas, defectos resueltos y pendientes con justificación») · **Versión verificada:** 2.2 · **Fecha:** noviembre de 2026

> Las cifras son **mediciones reales** de la última ejecución, hechas sobre una base de datos real (MariaDB en desarrollo; el CI usa MySQL 8). Lo que no pudo verificarse está en la sección 5.

## 1. Resumen ejecutivo

| Indicador | Resultado |
|---|---|
| Pruebas automáticas | **144 de 144 pasan** (11 suites) |
| Cobertura | líneas **89,4 %** · funciones **94,3 %** · sentencias 84,4 % · ramas 74,8 % |
| Análisis estático | backend **0** problemas · frontend **0 errores** y 9 avisos heredados |
| Seguridad de dependencias | **0** vulnerabilidades en producción (backend y frontend) |
| Build de producción | correcto · paquete inicial 191 kB (antes 582 kB) |
| Requisitos | 25 de 25 implementados · 23 verificados por completo · 2 con una parte sin verificar (correo real, cobro real) |
| Defectos | **18 encontrados y corregidos** · 0 críticos abiertos · 8 limitaciones declaradas |

**Conclusión:** el sistema está listo para un **piloto en modo de pagos simulado/sandbox**. El cobro con dinero real y el envío real de correos **no pueden darse por verificados** hasta probarlos con credenciales reales (ver sección 5).

## 2. Pruebas ejecutadas

| Suite | Pruebas | Resultado |
|---|---:|---|
| `flujo` (recorrido completo + reglas de triggers) | 42 | ✔ |
| `sanciones` | 21 | ✔ |
| `admin-crud` | 14 | ✔ |
| `perfil` | 11 | ✔ |
| `reset` (recuperar contraseña) | 11 | ✔ |
| `bootstrap` (primer admin) | 9 | ✔ |
| `pagos-wompi` (Wompi simulado) | 9 | ✔ |
| `pasarela` (firma oficial de Wompi) | 9 | ✔ |
| `acceso` | 8 | ✔ |
| `correo` (SMTP real de prueba) | 6 | ✔ |
| `seed` | 4 | ✔ |
| **Total** | **144** | **✔** |

Además se ejecutó **un ensayo real de respaldo y restauración** (24 tablas/vistas, 11 triggers, 2 procedimientos y 97 filas idénticas en origen y destino; un respaldo alterado fue rechazado) — ver `03-plan-de-respaldo.md`.

## 3. Defectos encontrados y resueltos

Todos se detectaron durante el desarrollo y la verificación (varios **gracias a las pruebas**), y cada uno quedó cubierto por una prueba o comprobación.

| ID | Sev. | Defecto | Cómo se detectó | Corrección | Cubierto por |
|---|:-:|---|---|---|---|
| D-01 | Alta | **Cualquiera podía registrarse como administrador o profesor** sin aprobación | Revisión de seguridad al diseñar el módulo de sanciones | El registro público solo crea acudientes; el resto lo crea un administrador | `flujo` |
| D-02 | Alta | Guardar la foto de perfil devolvía error 500 (columna `VARCHAR(255)` para una imagen) | Prueba manual del equipo | Columna `MEDIUMTEXT`, imagen reducida a 256 px en el navegador, validación de tamaño y formato en el servidor | `perfil` |
| D-03 | Alta | Guardar el perfil **borraba** la fecha de nacimiento y el teléfono | Reproducción contra una base real | Actualización parcial: lo que no se envía no se toca | `perfil` |
| D-04 | Alta | Una sesión abierta seguía funcionando aunque la cuenta se inactivara | Diseño del módulo de sanciones | El middleware verifica el estado y las sanciones en **cada petición** | `sanciones` |
| D-05 | Media | `ADMIN_EMAIL`/`ADMIN_PASSWORD` se ignoraban **en silencio** si ya había un administrador | Reporte del equipo («no deja iniciar como administrador») | El arranque lo avisa; script `reset-admin.cjs` | `bootstrap` |
| D-06 | Media | Datos que violaban una restricción `CHECK` (edades, valores, horas) devolvían **500** | `admin-crud` | Mapeo por número y por mensaje, con un mensaje claro por regla | `admin-crud` |
| D-07 | Media | Política de contraseña **inconsistente** (6 en el registro, 8 al restablecer, ninguna al crear admin/profesor) | `admin-crud` | Política única de 8 caracteres en todos los caminos (y en el formulario) | `admin-crud`, `reset` |
| D-08 | Media | Un curso con cupo 0 se creaba **con 25 en silencio** | `admin-crud` | Validación explícita (entero de 1 a 500) | `admin-crud` |
| D-09 | Media | Editar un curso sin enviar el profesor **lo dejaba sin profesor** | `admin-crud` | Actualización parcial | `admin-crud` |
| D-10 | Media | El token de recuperación viajaba en la respuesta de la API | Revisión de seguridad | Solo por correo (el modo demostración debe pedirse explícitamente); se guarda solo su hash; respuesta idéntica exista o no el correo | `reset` |
| D-11 | Media | La aceptación de la política de privacidad del registro **no llegaba al backend** | Revisión del flujo de consentimiento | Se envía y se exige; se guarda versión y fecha | `sanciones` |
| D-12 | Media | Un fallo de Wompi o de su red devolvía error 500 al usuario | Diseño de pruebas con Wompi simulado | Queda «en proceso» y se concilia solo cada 10 min | `pagos-wompi` |
| D-13 | Media | No existía pantalla para **crear observaciones** (el acudiente nunca vería nada) | Revisión de cobertura funcional | Pestaña Observaciones para profesor y administrador | manual (CP-28) |
| D-14 | Media | El repositorio traía `db.json` con **contraseñas en texto plano**, scripts de `json-server` rotos, una página `VerificarDB` rota y un logo con enlace externo vencido | Revisión del repositorio | Eliminados; logo propio | CI / build |
| D-15 | Media | Dependencia de desarrollo con vulnerabilidad **crítica** (`json-server`, sin uso) y otras corregibles | `npm audit` | Se quitó; correcciones compatibles; hallazgos: 12 → 3 (frontend) y 20 → 18 (backend), todos solo de herramientas de desarrollo | CI (`seguridad`) |
| D-16 | Baja | Fechas mostradas **un día antes** (desfase UTC en Colombia) | Revisión del frontend | Utilidades de fecha locales | build + manual |
| D-17 | Baja | Registros del servidor llenos de «errores» que eran reglas de negocio normales | Revisión de logs | Solo se registran los 500 | `flujo` |
| D-18 | Baja | Paquete inicial del frontend de 582 kB | Build | Carga diferida por pantalla: 191 kB | `npm run build` |

## 4. Defectos y limitaciones **pendientes**, con justificación

| ID | Sev. | Pendiente | Justificación | Plan |
|---|:-:|---|---|---|
| P-01 | Alta (riesgo) | **Cobro real con Wompi no verificado**: el código se probó contra un Wompi *simulado*; el checksum del webhook no se contrastó con un ejemplo oficial | Sin cuenta de comercio, llaves ni acceso de red desde el entorno de desarrollo; es un trámite del cliente | Prueba en sandbox (`11-despliegue.md` §5); hasta entonces, modo simulado |
| P-02 | Media | **Envío real de correo no verificado** (se probó el protocolo SMTP contra un servidor de prueba) | Requiere credenciales de un proveedor | Configurar Mailtrap/Brevo y anexar captura |
| P-03 | Media | **Sin pruebas automáticas de la interfaz** (E2E) | No hay navegador en el entorno de desarrollo; tiempo | 28 casos manuales (`02-plan-de-pruebas.md`); E2E con Playwright en el siguiente ciclo |
| P-04 | Media | **Despliegue en servidor no ejecutado** y modo `docker` de los scripts de respaldo sin ejecutar | Sin servidor ni Docker en el entorno de desarrollo | Ejecutar `11-despliegue.md` y anexar evidencia |
| P-05 | Baja | 18 vulnerabilidades moderadas (backend) y 3 (frontend: 1 alta, 2 moderadas) **solo en herramientas de desarrollo** (Jest, ESLint, servidor de desarrollo de Vite) | Su corrección exige actualizaciones mayores con cambios incompatibles; **no llegan a producción** (`npm audit --omit=dev` = 0) | Actualizar en un ciclo dedicado |
| P-06 | Baja | 9 avisos de lint `react-hooks/exhaustive-deps` en el frontend | Heredados; no afectan el comportamiento y arreglarlos mal introduce errores | Corregir con pruebas E2E |
| P-07 | Baja | El limitador de intentos es **por proceso** | Una sola réplica del backend en el despliegue previsto | Redis si se escala |
| P-08 | Baja | Las mensualidades se crean a mano; la conciliación solo cubre transacciones con id de Wompi; no hay pantalla para vincular un acudiente a un estudiante existente | Fuera del alcance del MVP | Backlog (`09-backlog-y-retrospectiva.md`) |

## 5. Lo que este informe **no** garantiza
- Comportamiento visual y de uso en navegadores y celulares (no automatizado; casos manuales pendientes de ejecutar).
- Rendimiento con carga alta (no se hicieron pruebas de carga).
- Cobros reales y entrega real de correos (ver P-01 y P-02).
- Cumplimiento legal del texto de la política de privacidad: es un **borrador** que debe revisar la dirección de la escuela y un asesor jurídico.

## 6. Cómo reproducir estas cifras
```bash
cd backend && DB_NAME=escuela_futbol_test DB_USER=root DB_PASSWORD=... npm run test:coverage && npm run lint
cd ../frontend && npm run lint && npm run build
npm audit --omit=dev      # en backend/ y en frontend/
```
