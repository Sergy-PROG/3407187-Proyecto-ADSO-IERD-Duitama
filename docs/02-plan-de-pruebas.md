# 02 · Plan de pruebas

**Proyecto:** Escuela de Fútbol IERD Duitama · **Entregable:** *Plan de pruebas* (captura, punto 3) · **Responsable sugerido:** Integrante 5 (calidad y pruebas)

## 1. Objetivo

Demostrar que el sistema funciona **integrado** (frontend + backend + base de datos) sin errores críticos, que respeta sus reglas de negocio y de
seguridad, y dejar un procedimiento repetible para volver a verificarlo en cada entrega.

## 2. Alcance

| Dentro | Fuera (y por qué) |
|---|---|
| API completa y reglas de la base de datos (triggers, CHECK, llaves) | Pruebas de carga y estrés: no se midió el comportamiento con cientos de usuarios simultáneos |
| Flujos de negocio: registro, hijos, cobros, abonos, acceso, mora, asistencia, notas, sanciones, correo, perfil | Cobro real con Wompi: requiere cuenta y llaves; se prueba en el sandbox (ver `11-despliegue.md`) |
| Interfaz de usuario, mediante **casos manuales** (sección 6) | Pruebas automáticas de la interfaz (E2E): no se implementaron |
| Seguridad básica: roles, sesión, límites de intentos, validación de entradas, dependencias | Prueba de penetración profesional |

## 3. Estrategia y niveles

| Nivel | Qué verifica | Herramienta | Dónde |
|---|---|---|---|
| Unitarias | Lógica pura: firma de integridad de Wompi (con el ejemplo oficial), mensajes de acceso, plantillas de correo | Jest | `pasarela`, `acceso`, `correo` |
| Integración (API + base de datos **real**) | Cada endpoint con su validación, permisos y las reglas de los triggers | Jest + Supertest + MySQL/MariaDB | `flujo`, `admin-crud`, `sanciones`, `perfil`, `reset`, `bootstrap`, `seed` |
| Integración con terceros simulados | Cobro con un **Wompi simulado** (servidor HTTP local) y correo con un **servidor SMTP real de prueba** | Jest + `smtp-server`, `mailparser` | `pagos-wompi`, `correo` |
| Sistema / aceptación (manual) | Recorridos completos en el navegador por rol | Casos CP-01…CP-25 | sección 6 |
| Calidad estática | Estilo y errores comunes del código | ESLint (backend y frontend) | CI |
| Seguridad de dependencias | Vulnerabilidades conocidas | `npm audit` | CI |

## 4. Entorno de pruebas

- Base de datos desechable cuyo nombre termina en `_test` (las pruebas **borran sus datos**; la suite se niega a correr contra otra base salvo en CI).
- Node 22, MySQL 8 (CI) / MariaDB (desarrollo). Datos de demostración con `node scripts/seed-demo.cjs`.
- Cómo ejecutarlas:

```bash
# base de pruebas (una vez)
sed 's/escuela_futbol/escuela_futbol_test/g' backend/database.sql | mysql -uroot -p
cd backend
DB_NAME=escuela_futbol_test DB_USER=root DB_PASSWORD=... npm run test:coverage   # pruebas + cobertura con umbrales
npm run lint
cd ../frontend && npm run lint && npm run build
```

## 5. Inventario de pruebas automáticas (144, en 11 suites)

| Suite | Pruebas | Qué cubre |
|---|---:|---|
| `flujo` | 42 | Recorrido completo: registro → «+» hijo → bloqueo → abonos/rechazo/idempotencia → activación → notas/asistencia/observaciones → cupo → webhook → mora → noticias → horarios → borrado en cascada |
| `sanciones` | 21 | Permisos exclusivos del admin, bloqueo inmediato de sesión, debido proceso, inmutabilidad, avisos, consentimiento |
| `admin-crud` | 14 | Usuarios, catálogos, profesores, cursos, estudiantes, horarios, noticias, vínculos; validaciones y reglas |
| `perfil` | 11 | Foto de perfil (tamaño y formato), actualización parcial, historial |
| `reset` | 11 | Recuperación de contraseña de punta a punta, un solo uso, vencimiento, anti-enumeración, límites de intentos |
| `bootstrap` | 9 | Primer administrador y restablecimiento de su clave |
| `pagos-wompi` | 9 | Checkout, confirmación, rechazo, referencia ajena, monto distinto, caída de la pasarela, conciliación, webhook |
| `pasarela` | 9 | Firma de integridad con el ejemplo oficial de Wompi, checksum de eventos, estados |
| `acceso` | 8 | Mensajes exactos de acceso según lo pagado |
| `correo` | 6 | Plantillas, modos de envío y entrega real por SMTP |
| `seed` | 4 | Datos de demostración coherentes |

**Resultado de la última ejecución:** 144 de 144 pasan · lint backend 0 problemas · cobertura de líneas 89,4 % (ver `08-informe-verificacion-calidad.md`).

## 6. Casos de prueba manuales (interfaz)

Usar los datos de `node scripts/seed-demo.cjs` (clave de todas las cuentas de demostración: `Demo2026!`). Cada integrante ejecuta los casos de su módulo,
marca el resultado y adjunta la captura (`C-n`). **Estos casos no los ejecuté yo: deben ejecutarlos ustedes.**

| ID | Caso | Pasos | Resultado esperado | Pasó | Falló | Evidencia | Quién |
|---|---|---|---|:-:|:-:|---|---|
| CP-01 | Registro de acudiente | Login → Registro → llenar, aceptar privacidad → enviar | Cuenta creada; puede entrar | ☐ | ☐ | | |
| CP-02 | Registro sin aceptar | Intentar registrar sin marcar la privacidad | No avanza; mensaje claro | ☐ | ☐ | | |
| CP-03 | Registro con clave corta | Clave de 6 caracteres | Rechazo: «mínimo 8 caracteres» | ☐ | ☐ | | |
| CP-04 | Login incorrecto | Clave errónea | «Credenciales incorrectas»; tras 10 intentos, bloqueo temporal | ☐ | ☐ | | |
| CP-05 | Recuperar contraseña | «¿Olvidaste…?» → correo → abrir enlace del correo → nueva clave | Mensaje «revisa tu correo»; el enlace abre la pantalla; al guardar, redirige al login y entra con la nueva | ☐ | ☐ | | |
| CP-06 | Enlace usado/vencido | Reutilizar el enlace | Mensaje de enlace inválido y botón «Solicitar un enlace nuevo» | ☐ | ☐ | | |
| CP-07 | Botón «+» | Acudiente → «+» → fecha de nacimiento → curso | Cursos filtrados por edad; costos visibles; exige marcar la autorización | ☐ | ☐ | | |
| CP-08 | Abono parcial | Pagos → pagar $30.000 de la inscripción → aprobar (simulado) | Saldo baja; mensaje «se han pagado $30.000; faltan $50.000» | ☐ | ☐ | | |
| CP-09 | Pago completo | Pagar inscripción y matrícula | El hijo pasa a «Al día» y se desbloquea su información | ☐ | ☐ | | |
| CP-10 | Selector de hijo | Cambiar de hijo en el selector | Cambian pagos y datos | ☐ | ☐ | | |
| CP-11 | Hijo bloqueado | Abrir Notas de un hijo sin pagar | Tarjeta de candado con lo que falta y botón «Ir a pagar» | ☐ | ☐ | | |
| CP-12 | Pago rechazado | En la pasarela simulada, «Rechazar» | No se acredita nada; se puede reintentar | ☐ | ☐ | | |
| CP-13 | Estudiante sin pagar | Login de Santiago (documento) | Acceso denegado con lo que falta | ☐ | ☐ | | |
| CP-14 | Estudiante activo | Login de Mateo | Ve notas, asistencia, horario | ☐ | ☐ | | |
| CP-15 | Asistencia | Profesor → Asistencia → marcar y corregir | Queda una sola marca por estudiante y sesión | ☐ | ☐ | | |
| CP-16 | Notas | Profesor → Notas → registrar | Aparece con su desempeño | ☐ | ☐ | | |
| CP-17 | Aislamiento del profesor | Profesor intenta ver un curso ajeno | No lo ve | ☐ | ☐ | | |
| CP-18 | Cursos y horarios | Admin crea cancha, curso y horario | Se listan; el horario muestra la cancha | ☐ | ☐ | | |
| CP-19 | Pago manual | Admin → Pagos → «Registrar pago» | Saldo actualizado | ☐ | ☐ | | |
| CP-20 | Noticia con vigencia | Admin crea noticia con «visible hasta» pasado | No se ve en la página pública | ☐ | ☐ | | |
| CP-21 | Norma | Admin → Sanciones → Normas → crear y desactivar | Desactivada, no se puede aplicar | ☐ | ☐ | | |
| CP-22 | Advertencia | Aplicar advertencia a un usuario | Queda en el historial; el usuario sigue entrando | ☐ | ☐ | | |
| CP-23 | Suspensión | Con la sesión del usuario abierta en otra ventana, suspenderlo | Su sesión se cierra; al entrar ve la norma y la fecha | ☐ | ☐ | | |
| CP-24 | Revocar | Revocar la sanción con motivo | Vuelve a entrar; la sanción queda «revocada» | ☐ | ☐ | | |
| CP-25 | Foto de perfil | Subir una foto de celular (varios MB) | Se guarda; se ve en el panel | ☐ | ☐ | | |
| CP-26 | Normas públicas | Abrir `/normas` sin sesión; imprimir | Se ven política, normas y procedimiento | ☐ | ☐ | | |
| CP-28 | Observación | Profesor → Observaciones → curso → estudiante → escribir → guardar | Aparece en la lista; el acudiente la ve en su pestaña Observaciones | ☐ | ☐ | | |
| CP-27 | Móvil | Abrir la aplicación en el celular | Se usa sin desbordes | ☐ | ☐ | | |

## 7. Criterios

- **Entrada:** base de pruebas creada, dependencias instaladas, datos de demostración sembrados.
- **Salida (aprobado):** 100 % de las pruebas automáticas pasan · lint sin errores · cobertura sobre los umbrales (líneas ≥ 85 %, funciones ≥ 90 %, sentencias ≥ 80 %, ramas ≥ 70 %) · 0 vulnerabilidades altas/críticas en dependencias de **producción** · casos manuales sin defectos críticos abiertos.

## 8. Gestión de defectos

Cada defecto es un *issue* de GitHub con etiqueta `defecto`, severidad (crítico / alto / medio / bajo), pasos para reproducirlo y el PR que lo corrige. Un defecto corregido debe dejar una **prueba que lo habría detectado**
(así se hizo con los defectos listados en `08-informe-verificacion-calidad.md`).

## 9. Responsables y calendario

Ver `10-plan-de-equipo-y-git.md` (reparto) y `06-plan-de-implantacion.md` (cronograma). Los casos manuales se reparten por módulo del integrante.

## 10. Riesgos de las pruebas

| Riesgo | Mitigación |
|---|---|
| La interfaz no tiene pruebas automáticas | Casos manuales con evidencia; revisión cruzada de PR |
| Wompi y SMTP reales no se pudieron verificar en el entorno de desarrollo | Prueba en sandbox/proveedor con la guía de `11-despliegue.md` antes de la sustentación |
| Las pruebas borran datos | Se niegan a correr si la base no termina en `_test` |
