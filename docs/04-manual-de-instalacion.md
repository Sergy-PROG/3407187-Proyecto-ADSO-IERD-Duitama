# 04 · Manual de instalación técnica

**Entregable:** *Manual de instalación* (captura, punto 6) · **Criterio 8 de la lista de chequeo.** Para producción con HTTPS ver `11-despliegue.md`.

## 1. Requisitos

| Componente | Versión | Para qué |
|---|---|---|
| Git | cualquiera | Clonar el repositorio |
| Docker + Docker Compose | Docker 24+ | **Opción A** (recomendada): levanta base de datos, backend y frontend |
| Node.js | 20.19+ o 22 | **Opción B**: ejecución sin Docker |
| MySQL | 8 | **Opción B**: base de datos |

## 2. Opción A — Docker (desarrollo y demostración)

```bash
git clone <URL-DEL-REPOSITORIO> escuela && cd escuela
cp .env.example .env            # Windows: copy .env.example .env
```

Editar `.env` y cambiar como mínimo: `DB_ROOT_PASSWORD`, `DB_PASSWORD`, `JWT_SECRET` (texto largo y aleatorio) y `ADMIN_EMAIL` / `ADMIN_PASSWORD` (primer administrador).

```bash
docker compose up --build
```

| Servicio | Dirección |
|---|---|
| Aplicación web | http://localhost:8080 |
| API (estado) | http://localhost:5000/api/health |
| MySQL (DBeaver / Workbench) | `localhost:3307`, usuario `DB_USER` (no puede ser `root`) |

El esquema (`backend/database.sql`) se importa **solo la primera vez**. Si lo cambias: `docker compose down -v && docker compose up --build` (**borra los datos**).

Datos de demostración (para capturas y sustentación): `docker compose exec backend node scripts/seed-demo.cjs` (clave de las cuentas: `Demo2026!`).

## 3. Opción B — Sin Docker

```bash
# 1) Base de datos: ejecutar backend/database.sql completo (consola, DBeaver o Workbench)
mysql -uroot -p < backend/database.sql

# 2) Backend
cd backend
cp .env.example .env          # completar DB_*, JWT_SECRET, FRONTEND_URL, CORS_ORIGIN
npm install
node scripts/crear-admin.cjs "Tu Nombre" tu@correo.com TuClave123 masculino
npm run dev                   # http://localhost:5000

# 3) Frontend (otra terminal)
cd frontend
cp .env.example .env          # VITE_API_URL=http://localhost:5000/api
npm install --legacy-peer-deps
npm run dev                   # http://localhost:5173
```

## 4. Variables de entorno

| Variable | Obligatoria | Descripción |
|---|:-:|---|
| `JWT_SECRET` | ✔ | Firma las sesiones. Genera uno con `openssl rand -hex 48` |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | ✔ | Conexión a la base (en Docker las define el compose) |
| `FRONTEND_URL` | ✔ | Dirección pública del frontend (los enlaces de los correos y el retorno del pago apuntan aquí) |
| `CORS_ORIGIN` | ✔ | Origen permitido del frontend |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NOMBRE` | opcional | Crea el primer administrador al arrancar, **solo si no hay ninguno** |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | producción | Correo (restablecer contraseña, avisos de sanciones) |
| `EXPOSE_RESET_TOKEN` | demo | `true` devuelve el enlace de restablecimiento en la respuesta (solo para demostrar **sin** SMTP). En producción: `false` |
| `PASARELA_MODO` | ✔ | `simulado` (no mueve dinero) o `wompi` |
| `WOMPI_ENV`, `WOMPI_PUBLIC_KEY`, `WOMPI_INTEGRITY_SECRET`, `WOMPI_EVENTS_SECRET` | con Wompi | Llaves del comercio |
| `PAGO_MONTO_MINIMO` | opcional | Monto mínimo por pago o abono (defecto 5000 COP) |
| `TRUST_PROXY` | tras proxy | `true` si hay Caddy/Nginx delante |

Cada ambiente tiene su propio archivo: `.env` (desarrollo), `.env.production` (producción). **Nunca se suben a Git** (`.gitignore`).

> Los scripts de `scripts/` son de Bash. Si aparece *«Permission denied»* (Windows/Git no conservan el permiso de ejecución): `chmod +x scripts/*.sh`, o ejecute el script con `bash scripts/backup.sh`. En Windows use Git Bash o WSL.

## 5. Verificación de la instalación

| Paso | Cómo | Resultado esperado |
|---|---|---|
| 1 | Abrir `/api/health` | `{"status":"ok"...}` |
| 2 | Abrir la aplicación y entrar con el administrador | Panel de administración |
| 3 | `docker compose ps` | Los 3 servicios en `healthy`/`running` |
| 4 | Con la demostración sembrada, entrar como `acudiente.demo@escuela.com` | Ve 3 hijos en 3 estados |
| 5 | `cd backend && npm run test:coverage` (base `_test`) | 144 pruebas pasan |

## 6. Actualizar a una versión nueva

```bash
scripts/backup.sh                       # SIEMPRE un respaldo antes
git pull
# si hay migraciones nuevas, ejecutarlas en orden (una sola vez): backend/migraciones/00X-*.sql
docker compose up -d --build
```

## 7. Problemas frecuentes

| Síntoma | Causa | Solución |
|---|---|---|
| El contenedor `db` no arranca: *«MYSQL_USER="root" is not allowed»* | `DB_USER=root` | Usa otro nombre (por defecto `app_escuela`) |
| Puerto 3306 u 8080 ocupados | Otro servicio en tu máquina | Cambia `DB_PORT_HOST`, `FRONTEND_PORT` o `BACKEND_PORT` en `.env` |
| Cambié `database.sql` y no se refleja | Solo se importa con el volumen vacío | `docker compose down -v && docker compose up --build` |
| No puedo entrar como administrador aunque puse `ADMIN_*` | Ya existía otro administrador (el arranque lo avisa en el log) | `node scripts/reset-admin.cjs correo NuevaClave123` (con Docker: `docker compose exec backend ...`) |
| Error al guardar la foto de perfil | Base creada con una versión anterior | Ejecutar `backend/migraciones/001-foto-mediumtext.sql` |
| No existen las tablas de sanciones | Base creada antes del módulo | Ejecutar `backend/migraciones/002-normas-y-sanciones.sql` |
| «No se pudo conectar con el servidor» en el navegador | `VITE_API_URL` o `CORS_ORIGIN` apuntan a otro lado | Corregir y reconstruir el frontend (`VITE_API_URL` se fija al compilar) |
| El correo de restablecer no llega | `SMTP_*` sin configurar o credenciales erróneas | Revisar `docker compose logs backend` (muestra el motivo) |
| «Demasiados intentos» | Límite de intentos (10 login / 5 olvido por 15 min) | Esperar 15 minutos |
