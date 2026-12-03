# 05 · Manual de usuario

**Entregable:** *Manual de usuario* (captura, punto 5) · **Criterio 8 de la lista de chequeo:** «manual de usuario con capturas **reales** del sistema».
**Responsable sugerido:** Integrante 4.

> ### ⚠️ Pendiente para el equipo: las capturas
> El criterio exige capturas reales. **No las puedo generar**: no puedo abrir el sistema en un navegador. Cada recuadro `📸 C-nn` indica **qué pantalla capturar**.
> Para que todas salgan con datos coherentes: levanten el sistema, ejecuten `node scripts/seed-demo.cjs` y usen las cuentas de la sección 1.
> Guarden las imágenes en `docs/capturas/C-nn.png` y reemplacen cada recuadro por `![C-nn](capturas/C-nn.png)`.

## 1. Cuentas de demostración (clave de todas: `Demo2026!`)

| Para mostrar | Correo | Qué verán |
|---|---|---|
| Acudiente con 3 hijos en 3 estados | `acudiente.demo@escuela.com` | Santiago (nada pagado), Valentina (abono parcial), Mateo (activo) |
| Acudiente en mora | `acudiente2.demo@escuela.com` | Camila suspendida por una mensualidad vencida |
| Cuenta suspendida | `suspendido.demo@escuela.com` | Mensaje de suspensión con la norma y la fecha |
| Profesor | `carlos.demo@escuela.com` | Cursos, asistencia, notas |
| Estudiante activo | `1000000003@estudiante.escuelafutbol.local` (clave: `1000000003`) | Notas, asistencia, horario |
| Estudiante sin pagar | `1000000001@estudiante.escuelafutbol.local` (clave: `1000000001`) | Acceso denegado con lo que falta |
| Administrador | el que configuraron (`ADMIN_EMAIL`) o `admin.demo@escuela.com` | Todos los módulos |

## 2. Primeros pasos (todos los usuarios)

### 2.1 Registrarse (acudientes)
1. En la página de inicio pulse **Iniciar sesión** y luego **Registrarse**.
2. Complete nombre, correo, contraseña (**mínimo 8 caracteres**), teléfono y parentesco.
3. Lea y marque la aceptación de las **normas de uso y la política de privacidad** (puede leer el texto completo en `/normas`). Sin aceptar no se puede registrar.
4. Pulse **Crear cuenta** e inicie sesión.

📸 **C-01** formulario de registro · 📸 **C-02** ventana de privacidad aceptada

> Los **profesores y administradores** no se registran: los crea un administrador. Los **estudiantes** los registra su acudiente.

### 2.2 Iniciar sesión
Escriba correo y contraseña. Si hay un problema verá un mensaje claro:

| Mensaje | Qué significa | Qué hacer |
|---|---|---|
| «Credenciales incorrectas» | Correo o contraseña erróneos | Reintente o recupere la contraseña |
| «Demasiados intentos…» | Más de 10 intentos en 15 minutos | Espere 15 minutos |
| «Acceso pendiente de pago» (estudiantes) | Falta pagar inscripción/matrícula; el mensaje dice cuánto | Pídale al acudiente que pague |
| «Cuenta suspendida» | Una medida disciplinaria vigente; indica la norma y hasta cuándo | Comunicarse con la escuela para presentar descargos |
| «Cuenta inactiva» | La escuela desactivó la cuenta | Comunicarse con la escuela |

📸 **C-03** pantalla de inicio de sesión · 📸 **C-04** mensaje de acceso pendiente de pago (login de Santiago) · 📸 **C-05** mensaje de cuenta suspendida (`suspendido.demo`)

### 2.3 Recuperar la contraseña
1. En el inicio de sesión pulse **¿Olvidaste tu contraseña?** y escriba su correo.
2. Verá «revisa tu bandeja». Recibirá un **correo** con un botón **Elegir una contraseña nueva** (vence en 60 minutos y sirve una sola vez).
3. El botón abre una pantalla donde escribe la nueva contraseña dos veces. Al guardar, el sistema lo lleva solo al inicio de sesión.
4. Recibirá otro correo avisando que la contraseña cambió (si no fue usted, avise a la escuela).

Si el enlace venció o ya se usó, la pantalla lo dice y ofrece **Solicitar un enlace nuevo**.
📸 **C-06** modal «olvidé mi contraseña» · 📸 **C-07** correo recibido · 📸 **C-08** pantalla de nueva contraseña · 📸 **C-09** contraseña actualizada

### 2.4 Mi perfil
Abra **Mi Perfil**: puede cambiar apodo, teléfono y foto. La foto se reduce sola (puede subir una de celular). Nombre, correo y fecha de nacimiento no se editan (los cambia la escuela).
📸 **C-10** modal de perfil con foto

## 3. Acudiente

### 3.1 Registrar a un hijo (botón «+»)
1. En el selector de hijos pulse **➕ Agregar hijo** (o **Registrar mi primer hijo**).
2. Complete nombre, documento, sexo, fecha de nacimiento (y EPS si desea). Al indicar la fecha, el sistema muestra **solo los cursos que corresponden a la edad**, con sus cupos.
3. Elija el curso. Verá **cuánto deberá pagar** (inscripción + matrícula).
4. Marque la **autorización** del tratamiento de los datos de su hijo/a (obligatoria: es un menor de edad) y pulse **Registrar hijo**.

El hijo queda en estado **pendiente** y se le abren los cobros. 📸 **C-11** selector con el botón «+» · 📸 **C-12** formulario «Registrar un hijo» con costos

### 3.2 Pagar
1. Elija el hijo en el selector y abra la pestaña **💳 Pagos**.
2. Cada cobro muestra **valor, pagado y falta**. Puede pagar **el total** o **un abono** (escriba el monto; mínimo $5.000).
3. Pulse **Pagar**: lo lleva a la pasarela (Wompi). En el modo de demostración verá una pantalla de **pasarela simulada** con «Aprobar / Rechazar» y la leyenda «no se cobra dinero real».
4. Al volver verá «¡Pago aprobado!» y el saldo actualizado. Si el pago queda «en proceso», la pantalla lo vuelve a consultar sola.

La **matrícula** solo se puede pagar cuando la inscripción esté completa. Cuando todo lo requerido llega a $0, el hijo queda **activo** y el estudiante puede entrar.
📸 **C-13** pestaña Pagos con abono parcial (Valentina) · 📸 **C-14** pasarela simulada · 📸 **C-15** resultado «Pago aprobado» · 📸 **C-16** historial de pagos desplegado

### 3.3 Ver la información de mis hijos
Con el hijo **activo**: **Notas** (con desempeño), **Asistencia**, **Horario** (con cancelaciones y reprogramaciones) y **Observaciones**. Si el hijo aún no tiene acceso, esas pestañas muestran un candado y el motivo, con un botón **Ir a pagar**.
📸 **C-17** Inicio con el estado de los hijos · 📸 **C-18** pestaña Notas de Mateo · 📸 **C-19** candado en una pestaña de Santiago

## 4. Estudiante
Inicia sesión con el correo interno que le asignó el sistema (`documento@estudiante.escuelafutbol.local`) y su documento como clave inicial. **Solo entra si su inscripción y matrícula están pagadas.** Ve su horario, notas y asistencia.
📸 **C-20** panel del estudiante (Mateo)

## 5. Profesor
Solo ve sus propios cursos y estudiantes.
- **Asistencia:** elija curso y fecha, marque *Presente / Ausente / Justificado*. Volver a marcar corrige (no duplica).
- **Notas:** elija curso y estudiante, califique por especialidad (0 a 10); el sistema muestra el desempeño.
- **Observaciones:** elija curso y estudiante, escriba y escoja la gravedad. Las ve el acudiente. **No escriba diagnósticos médicos ni datos personales innecesarios** (norma N-05).

📸 **C-21** Asistencia · 📸 **C-22** Notas · 📸 **C-23** Observaciones

## 6. Administrador

| Pestaña | Para qué |
|---|---|
| 🏠 Resumen | Totales de la escuela, pagos vencidos y **sanciones vigentes** |
| 🎓 Estudiantes | Crear/editar/eliminar; ver estado de inscripción (activa, pendiente, suspendida…) |
| 👨‍🏫 Profesores | Crear profesores y asignarles especialidades |
| 🏷️ Categorías · 🏟️ Cursos · 🏟️ Canchas · 📅 Horarios | Estructura deportiva (cursos **mixtos**, máximo 3 por profesor) |
| 💳 Pagos · 💰 Tipos de Pago | Cartera: crear cobros, **registrar pagos recibidos en efectivo/consignación**, y definir los valores |
| ✅ Asistencia · 📊 Notas · 📝 Observaciones | Igual que el profesor, sobre cualquier curso |
| 📰 Noticias | Publicar con fecha de vigencia y adjuntos (se ven en la página pública) |
| 👥 Usuarios | Crear administradores |
| 🛡️ **Sanciones** | Ver sección 6.1 |

📸 **C-24** Resumen · 📸 **C-25** Estudiantes · 📸 **C-26** Pagos (cartera) · 📸 **C-27** Registrar pago manual · 📸 **C-28** Tipos de Pago

### 6.1 Sanciones y normas (exclusivo del administrador)
**Normas.** Pestaña *Sanciones → Normas*: el reglamento de uso y privacidad (12 normas iniciales en 5 categorías). Puede crear, editar, **desactivar** (no se eliminan si ya se aplicaron).
📸 **C-29** lista de normas

**Aplicar una sanción.**
1. *Sanciones → + Nueva sanción*. Busque al usuario (aparecen sus **antecedentes**).
2. Elija la **norma incumplida**; el sistema propone la medida sugerida.
3. Elija la medida: **Advertencia** (queda registrada, no bloquea), **Suspensión temporal** (indique los días) o **Bloqueo definitivo**.
4. Escriba los **hechos concretos** (mínimo 20 caracteres), la evidencia y, si ya los dio, los descargos del usuario. Confirme.

Efecto: la medida rige **de inmediato** (si la persona tiene la sesión abierta, se cierra) y se **avisa por correo** (a los acudientes, si es un estudiante). No puede sancionarse a sí mismo ni al único administrador activo.
📸 **C-30** formulario de nueva sanción con antecedentes · 📸 **C-31** lista de sanciones con medida vigente

**Debido proceso.** En *Ver / gestionar* puede registrar los **descargos** y la evidencia mientras la sanción esté activa, y **revocarla** con un motivo (restablece el acceso al instante). Las sanciones **nunca se borran ni se editan**: queda su historial.
📸 **C-32** detalle de una sanción · 📸 **C-33** sanción revocada

## 7. Página pública «Normas y privacidad»
En `/normas` (también desde el pie de página) cualquier persona lee la política de tratamiento de datos, las normas, las medidas y el procedimiento; puede **imprimirla**.
📸 **C-34** página de normas

## 8. Preguntas frecuentes

| Pregunta | Respuesta |
|---|---|
| ¿Por qué mi hijo no puede entrar? | Faltan pagos de inscripción/matrícula; el mensaje dice exactamente cuánto |
| ¿Puedo pagar por partes? | Sí, con abonos de mínimo $5.000 |
| ¿Se guardan los datos de mi tarjeta? | No. El pago lo procesa Wompi; el sistema nunca los ve |
| No me llega el correo para cambiar la contraseña | Revise «spam»; si no llega, avise a la escuela |
| ¿Cómo corrijo los datos de mi hijo? | Comuníquese con la escuela (administración) |
| ¿Qué es una sanción? | Una medida por incumplir una norma publicada en `/normas`; puede presentar descargos |
