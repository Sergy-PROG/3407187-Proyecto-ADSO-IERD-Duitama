# 03 · Plan de respaldo y recuperación

**Proyecto:** Escuela de Fútbol IERD Duitama · **Entregable:** *Plan de respaldo* (captura, punto 4) · **Criterio 9 de la lista de chequeo** · **Responsable sugerido:** Integrante 2

## 1. Objetivo

Poder recuperar el sistema ante pérdida de datos (falla del servidor, error humano, daño de la base) con una pérdida máxima de datos de **24 horas (RPO)** y un tiempo de recuperación de **1 hora (RTO)**.

## 2. Qué se respalda y qué no

| Elemento | Dónde vive | Cómo se protege |
|---|---|---|
| **Base de datos** `escuela_futbol` (tablas, datos, vistas, **procedimientos y triggers**, donde están las reglas de negocio) | Volumen de Docker `db_data` | `scripts/backup.sh` (dump verificado) |
| Fotos de perfil | Dentro de la base (columna `usuario.foto`) | Van en el mismo respaldo |
| Código fuente | GitHub | El propio repositorio (ramas protegidas) |
| Secretos (`.env`, `.env.production`) | Servidor | **Copia aparte, cifrada, fuera del repositorio** (gestor de contraseñas o disco cifrado): sin `JWT_SECRET` las sesiones se invalidan, sin `SMTP_*`/`WOMPI_*` hay que volver a pedirlos |
| Certificados HTTPS | Volumen `caddy_data` | Se regeneran solos (Let's Encrypt); no requieren respaldo |
| Dinero y datos de tarjeta | Wompi | No están en este sistema |

## 3. Frecuencia y retención

| Qué | Frecuencia | Retención |
|---|---|---|
| Respaldo automático | **Diario a las 2:00 a. m.** | 14 días en el servidor (`RETENCION_DIAS`) |
| Respaldo antes de cada despliegue o migración | Manual, justo antes | Hasta confirmar que todo funciona |
| Copia **fuera del servidor** | Diaria, después del respaldo | 8 semanas (un respaldo por semana) |
| Ensayo de restauración | **Mensual** y antes de la sustentación | — |

## 4. Procedimiento de respaldo

> Si aparece *«Permission denied»* (Windows/Git no conservan el permiso de ejecución): `chmod +x scripts/*.sh`, o ejecute el script con `bash scripts/backup.sh`. En Windows use Git Bash o WSL.

```bash
scripts/backup.sh /var/backups/escuela          # Docker (por defecto) o MODO=local con mysqldump
```

El script: (1) hace el dump con `--single-transaction --routines --triggers` (copia consistente sin detener el servicio); (2) **verifica** que el archivo
comprimido esté íntegro, que contenga la tabla `usuario`, los procedimientos y los triggers; (3) crea la suma SHA-256; (4) borra los respaldos con más de 14 días.
Si algo falla, **termina con error y no deja un respaldo falso**.

Programación (cron del servidor):

```cron
0 2 * * *  cd /opt/escuela && scripts/backup.sh /var/backups/escuela >> /var/log/escuela-backup.log 2>&1
30 2 * * * rclone copy /var/backups/escuela remoto:escuela-respaldos --max-age 26h   # copia fuera del servidor
```

Recomendaciones: cifrar la copia externa (`gpg --symmetric`), y **revisar que exista un respaldo de las últimas 26 h** (alerta por correo o revisión semanal).

## 5. Procedimiento de recuperación

1. **Detener la escritura:** `docker compose -f docker-compose.prod.yml stop backend`.
2. **Elegir el respaldo** más reciente sano: `ls -t /var/backups/escuela/*.sql.gz | head`.
3. **Restaurar:** `scripts/restore.sh /var/backups/escuela/escuela_futbol_AAAAMMDD_HHMMSS.sql.gz` (verifica la suma SHA-256, pide confirmar escribiendo `SI`).
4. **Iniciar:** `docker compose -f docker-compose.prod.yml start backend` y revisar `https://DOMINIO/api/health`.
5. **Comprobar** entrando como administrador y revisando los totales del Resumen.
6. **Registrar** el incidente: fecha, causa, respaldo usado, datos perdidos.

**Ensayo sin riesgo:** `DB_DESTINO=escuela_futbol_ensayo scripts/restore.sh archivo.sql.gz --si` restaura en otra base sin tocar la real.

## 6. Evidencia: ensayo real de respaldo y restauración

Con la base sembrada con datos de demostración se ejecutó `backup.sh`, luego `restore.sh` en **otra base**, y se compararon ambas:

| | Base original | Base restaurada |
|---|---:|---:|
| Tablas y vistas | 24 | 24 |
| Triggers | 11 | 11 |
| Procedimientos | 2 | 2 |
| Filas en total | 97 | 97 |

Además: el trigger de la regla «un administrador no se sanciona a sí mismo» **siguió funcionando en la base restaurada**, y un respaldo con un byte alterado fue **rechazado** por la verificación de integridad.

> Limitación honesta: el ensayo se hizo con `MODO=local` (mysqldump sobre MariaDB). El modo `docker` usa el mismo dump ejecutado dentro del contenedor, pero **no se pudo ejecutar en el entorno de desarrollo** (sin Docker). Deben repetir el ensayo en su servidor y anexar la salida.

## 7. Migración de datos y de esquema

- **Cambios de esquema entre versiones:** `backend/migraciones/` (`001-foto-mediumtext.sql`, `002-normas-y-sanciones.sql`). Se ejecutan **una vez**, en orden, **después de un respaldo**.
- **Datos del esquema anterior (v1):** no hay migración automática. El esquema cambió de fondo (usuarios unificados, inscripciones, pagos como obligación + transacciones); la instalación es sobre una base nueva. Si hubiera datos reales de v1, habría que escribir un script de transformación (queda registrado como trabajo pendiente en el backlog).

## 8. Responsabilidades

| Tarea | Responsable |
|---|---|
| Programar y vigilar el respaldo diario y la copia externa | Integrante 2 |
| Ensayo mensual de restauración y registro de resultados | Integrante 2 + otro integrante (revisión cruzada) |
| Custodia de las copias de los secretos | Integrante 3 |
| Aprobar la política de retención | Docente / cliente |
