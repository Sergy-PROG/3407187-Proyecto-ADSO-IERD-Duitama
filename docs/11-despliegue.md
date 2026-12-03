# 11 · Despliegue, ambientes, correo y pagos

**Entregable:** *Despliegue de la aplicación* (captura, punto 1) · **Criterio 7 de la lista de chequeo** («sistema desplegado en un entorno accesible distinto al local; configuración separada por ambiente»).

> **Honestidad sobre el estado.** Esta guía y los archivos de despliegue (`docker-compose.prod.yml`, `Caddyfile`, `.env.production.example`) están escritos y validados sintácticamente, pero
> **el despliegue real en un servidor no se pudo ejecutar desde el entorno de desarrollo** (sin servidor, dominio, Docker ni credenciales). Deben ejecutarlo ustedes y anexar la evidencia (sección 8).

## 1. Ambientes y separación de la configuración

| | Desarrollo | Pruebas / CI | Producción |
|---|---|---|---|
| Para qué | Programar | Verificar automáticamente | Usuarios reales |
| Orquestación | `docker-compose.yml` | GitHub Actions (`ci.yml`) | `docker-compose.prod.yml` |
| Variables | `.env` | variables del workflow | `.env.production` (fuera de Git) |
| Base de datos | local (puerto 3307 visible) | servicio MySQL efímero | red interna, **sin puertos publicados** |
| Acceso | `localhost` | — | `https://DOMINIO` (Caddy, HTTPS automático) |
| Pasarela | `simulado` | `simulado` | `wompi` cuando esté aprobada |
| Token de recuperación | puede salir en la respuesta (`EXPOSE_RESET_TOKEN`) | no | **nunca** (solo por correo) |
| Respaldos | manual | — | diario automático (`03-plan-de-respaldo.md`) |

```mermaid
flowchart LR
    U[Navegador] -->|HTTPS 443| C[Caddy]
    C -->|/api/*| B[Backend Node]
    C -->|/*| F[Frontend Nginx]
    B --> D[(MySQL)]
    B -->|HTTPS| W[Wompi]
    W -->|webhook /api/pagos/webhook/wompi| C
    B -->|SMTP| M[Proveedor de correo]
```

## 2. Requisitos del servidor

- Linux con **2 GB de RAM**, Docker y Docker Compose, puertos **80 y 443** abiertos, y un **dominio** que apunte a la IP del servidor (registro A).
- Opciones de alojamiento: un VPS económico, una máquina virtual en la nube o un servidor de la institución. *Verifiquen las condiciones y precios vigentes del proveedor que elijan; no los verifiqué.*
- Sin dominio propio, existen servicios de subdominios gratuitos (por ejemplo DuckDNS) que sirven para la sustentación; Caddy obtiene el certificado igualmente.

## 3. Pasos

```bash
# 1) En el servidor
sudo apt update && sudo apt install -y git ca-certificates curl
curl -fsSL https://get.docker.com | sudo sh
sudo ufw allow 22 && sudo ufw allow 80 && sudo ufw allow 443 && sudo ufw enable   # firewall

# 2) Código y configuración
git clone <URL-DEL-REPOSITORIO> /opt/escuela && cd /opt/escuela
cp .env.production.example .env.production
nano .env.production            # DOMINIO, claves, JWT_SECRET (openssl rand -hex 48), SMTP_*, ADMIN_*

# 3) Levantar
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build

# 4) Verificar
docker compose -f docker-compose.prod.yml ps
curl https://TU-DOMINIO/api/health
```

Entrar a `https://TU-DOMINIO` con `ADMIN_EMAIL`/`ADMIN_PASSWORD` y **cambiar la clave**. Programar el respaldo diario (`03-plan-de-respaldo.md`, sección 4).

## 4. Correo (restablecer contraseña y avisos)

El backend envía por **SMTP** con cualquier proveedor. Valores típicos (verifiquen en el panel del proveedor, pueden cambiar):

| Proveedor | `SMTP_HOST` | `SMTP_PORT` | Nota |
|---|---|---|---|
| **Mailtrap** (bandeja de pruebas) | `sandbox.smtp.mailtrap.io` | 2525 | Ideal para la **sustentación**: los correos no salen a nadie y se ven en su bandeja web |
| Brevo | `smtp-relay.brevo.com` | 587 | Plan gratuito con límite diario |
| Gmail | `smtp.gmail.com` | 587 | Requiere verificación en 2 pasos y una *contraseña de aplicación* |

Prueba: «¿Olvidaste tu contraseña?» con un usuario existente → debe aparecer el correo en la bandeja → el enlace abre `/restablecer-contrasena`. Si falla, `docker compose logs backend` muestra el motivo (credenciales, puerto, etc.).
En producción, `SMTP_HOST` es **obligatorio** (el compose no arranca sin él) y el enlace jamás viaja en la respuesta de la API.

## 5. Pagos: qué hace falta para que se mueva dinero de verdad

**El código de cobro está implementado y probado contra un Wompi simulado, pero mover dinero real no depende del código**: depende de un trámite con Wompi. Lo que ya funciona y lo que falta:

| Ya implementado | Lo que deben gestionar ustedes |
|---|---|
| Checkout de Wompi con firma de integridad (verificada con el ejemplo oficial de su documentación) | Crear una cuenta de **comercio** en Wompi y completar la verificación (documentos y cuenta bancaria del titular) |
| Confirmación al volver del pago consultando a Wompi, webhook firmado, conciliación cada 10 min, idempotencia, validación de monto | Obtener las **llaves de producción** (`pub_prod_…`, secreto de integridad y de eventos) |
| Pagos manuales (efectivo/consignación) | Una **URL pública con HTTPS** para el webhook: `https://DOMINIO/api/pagos/webhook/wompi` y registrarla en el panel de Wompi |
| Modo simulado para demostrar sin riesgo | Definir con la escuela los términos de cobro (valores, devoluciones) y la política de datos aprobada |

**Prueba obligatoria en sandbox antes de cobrar:** con llaves de *sandbox* (`pub_test_…`) y `PASARELA_MODO=wompi`, `WOMPI_ENV=sandbox`:

1. Registrar un hijo y pagar un abono desde la pestaña Pagos → el navegador debe ir al checkout de Wompi.
2. Pagar con una tarjeta de prueba **aprobada** → al volver, el saldo baja. Repetir con una **declinada** → no se acredita. *(Las tarjetas y números de prueba están en la documentación de Wompi, docs.wompi.co; verifíquenlos allí.)*
3. Confirmar que el **webhook** llega (panel de Wompi → eventos) y que el checksum es aceptado. **Esta es la única parte que no pude contrastar con un ejemplo oficial**: si el webhook se rechaza, el pago igual se acredita por la confirmación al volver y por la conciliación, pero hay que reportarlo.
4. Anexar capturas del flujo (evidencia para el informe).

Para la sustentación basta el **modo simulado o el sandbox**: la lista de chequeo exige que el sistema funcione sin errores críticos, no que cobre dinero real.

## 5.1 Cobros reales: consideraciones legales y de negocio

Cobrar dinero de verdad implica obligaciones más allá del software: cuenta y titular del comercio, política de devoluciones, facturación, y el tratamiento de datos personales (el responsable debe ser la escuela, con su política aprobada — la de `/normas` es un **borrador** que debe revisar la dirección y un asesor jurídico). Recomiendo que la decisión de activar cobros reales la tome la escuela, no el equipo de desarrollo.

## 6. Operación

| Tarea | Comando |
|---|---|
| Ver estado | `docker compose -f docker-compose.prod.yml ps` |
| Ver registros | `docker compose -f docker-compose.prod.yml logs -f backend` |
| Actualizar | `scripts/backup.sh && git pull && docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build` |
| Volver atrás | `git checkout <versión-anterior>` + reconstruir; si hubo migración de base, `scripts/restore.sh <respaldo previo>` |
| Reiniciar | `docker compose -f docker-compose.prod.yml restart backend` |

## 7. Seguridad del despliegue

- La base de datos no publica puertos; solo Caddy expone 80/443. Firewall activo y acceso SSH con llave.
- Contraseñas largas y distintas en `.env.production`; ese archivo con permisos `600` y copia cifrada aparte.
- `EXPOSE_RESET_TOKEN=false` (forzado en el compose de producción) y `TRUST_PROXY=true` para que los límites de intentos usen la IP real.
- Cabeceras de seguridad (HSTS, `X-Frame-Options`, `Referrer-Policy`) desde el `Caddyfile`.

## 8. Evidencia que deben anexar (criterio 7)

- [ ] URL pública funcionando (`https://…`) y captura del candado HTTPS.
- [ ] Captura de `docker compose ps` en el servidor.
- [ ] Captura de `/api/health`.
- [ ] Captura del correo de restablecimiento recibido (Mailtrap u otro).
- [ ] Captura de un pago de prueba aprobado (simulado o sandbox).
- [ ] Salida del primer respaldo (`scripts/backup.sh`).
