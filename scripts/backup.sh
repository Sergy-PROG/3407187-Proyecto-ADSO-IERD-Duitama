#!/usr/bin/env bash
# Respaldo de la base de datos (tablas, datos, vistas, PROCEDIMIENTOS y TRIGGERS: donde viven las reglas de negocio).
#
#   scripts/backup.sh [carpeta_destino]        (por defecto ./backups)
#
#   MODO=docker  (por defecto si existe docker): dump dentro del contenedor "db" de docker compose.
#   MODO=local   : usa un mysqldump instalado; lee DB_HOST, DB_PORT, DB_USER, DB_PASSWORD y DB_NAME del entorno.
#   RETENCION_DIAS=14  (días que se conservan los respaldos locales)
#
# Cada respaldo se VERIFICA (gzip íntegro, trae las tablas y los procedimientos) y se acompaña de su suma SHA-256.
set -euo pipefail
cd "$(dirname "$0")/.."

DESTINO="${1:-backups}"
RETENCION_DIAS="${RETENCION_DIAS:-14}"
MODO="${MODO:-$(command -v docker >/dev/null 2>&1 && [ -f docker-compose.yml ] && echo docker || echo local)}"
DB_NAME="${DB_NAME:-escuela_futbol}"
OPCIONES="--single-transaction --routines --triggers --events --default-character-set=utf8mb4 --databases ${DB_NAME}"
mkdir -p "$DESTINO"
ARCHIVO="$DESTINO/escuela_futbol_$(date +%Y%m%d_%H%M%S).sql.gz"
TEMPORAL="$ARCHIVO.parcial"
trap 'rm -f "$TEMPORAL"' EXIT

echo "→ Respaldando ($MODO) hacia $ARCHIVO"
if [ "$MODO" = "docker" ]; then
  # La contraseña se toma del propio contenedor: no pasa por la línea de comandos ni por el historial.
  docker compose exec -T db sh -c "mysqldump -uroot -p\"\$MYSQL_ROOT_PASSWORD\" $OPCIONES" | gzip -9 > "$TEMPORAL"
else
  ARGS=(-u"${DB_USER:-root}")
  [ -n "${DB_HOST:-}" ] && ARGS+=(-h"$DB_HOST" -P"${DB_PORT:-3306}")
  MYSQL_PWD="${DB_PASSWORD:-}" mysqldump "${ARGS[@]}" $OPCIONES | gzip -9 > "$TEMPORAL"
fi

# ---- Verificación: un respaldo que no se puede restaurar no sirve ----
gzip -t "$TEMPORAL" || { echo "✗ El archivo comprimido está dañado"; exit 1; }
[ "$(stat -c %s "$TEMPORAL")" -gt 2000 ] || { echo "✗ El respaldo es sospechosamente pequeño"; exit 1; }
zcat "$TEMPORAL" | grep -q 'CREATE TABLE `usuario`' || { echo "✗ El respaldo no contiene la tabla usuario"; exit 1; }
zcat "$TEMPORAL" | grep -q 'sp_actualizar_estado_inscripcion' || { echo "✗ El respaldo no contiene los procedimientos almacenados"; exit 1; }
zcat "$TEMPORAL" | grep -q 'trg_pago_ai' || { echo "✗ El respaldo no contiene los triggers"; exit 1; }

mv "$TEMPORAL" "$ARCHIVO"
( cd "$DESTINO" && sha256sum "$(basename "$ARCHIVO")" > "$(basename "$ARCHIVO").sha256" )
echo "✓ Respaldo verificado: $ARCHIVO ($(du -h "$ARCHIVO" | cut -f1))"

# ---- Retención local ----
find "$DESTINO" -name 'escuela_futbol_*.sql.gz' -mtime +"$RETENCION_DIAS" -print -delete | sed 's/^/  (eliminado por antigüedad) /' || true
find "$DESTINO" -name 'escuela_futbol_*.sql.gz.sha256' -mtime +"$RETENCION_DIAS" -delete || true
echo "  Recuerda copiar el respaldo FUERA del servidor (otra máquina, nube o disco externo)."
