#!/usr/bin/env bash
# Restaura un respaldo creado con scripts/backup.sh
#
#   scripts/restore.sh backups/escuela_futbol_AAAAMMDD_HHMMSS.sql.gz [--si]
#
#   --si              no pide confirmación (para automatizar)
#   DB_DESTINO=otra   restaura en OTRA base (ensayo de restauración sin tocar la real)
#   MODO=docker|local, DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME  (igual que backup.sh)
#
# ¡Restaurar sobre la base real REEMPLAZA sus datos actuales!
set -euo pipefail
cd "$(dirname "$0")/.."

ARCHIVO="${1:-}"
[ -n "$ARCHIVO" ] && [ -f "$ARCHIVO" ] || { echo "Uso: scripts/restore.sh <archivo.sql.gz> [--si]"; exit 1; }
MODO="${MODO:-$(command -v docker >/dev/null 2>&1 && [ -f docker-compose.yml ] && echo docker || echo local)}"
DB_ORIGEN="${DB_NAME:-escuela_futbol}"
DB_DESTINO="${DB_DESTINO:-$DB_ORIGEN}"

# Integridad antes de tocar nada
if [ -f "$ARCHIVO.sha256" ]; then
  ( cd "$(dirname "$ARCHIVO")" && sha256sum -c "$(basename "$ARCHIVO").sha256" >/dev/null ) || { echo "✗ La suma SHA-256 no coincide: el respaldo se alteró o se dañó"; exit 1; }
  echo "✓ Suma SHA-256 verificada"
fi
gzip -t "$ARCHIVO" || { echo "✗ El archivo comprimido está dañado"; exit 1; }

if [ "${2:-}" != "--si" ]; then
  echo "Se va a restaurar $ARCHIVO en la base «$DB_DESTINO» (MODO=$MODO)."
  echo "Los datos actuales de esa base SE REEMPLAZAN."
  read -r -p "Escribe SI para continuar: " r
  [ "$r" = "SI" ] || { echo "Cancelado."; exit 1; }
fi

# Se quitan los DEFINER (usuario que creó los triggers) para poder restaurar en otro servidor,
# y se cambia el nombre de la base si es un ensayo.
FILTRO=(sed -E 's/DEFINER=`[^`]*`@`[^`]*`//g')
RENOMBRAR=(cat)
[ "$DB_DESTINO" != "$DB_ORIGEN" ] && RENOMBRAR=(sed "s/\`$DB_ORIGEN\`/\`$DB_DESTINO\`/g")

echo "→ Restaurando..."
if [ "$MODO" = "docker" ]; then
  zcat "$ARCHIVO" | "${FILTRO[@]}" | "${RENOMBRAR[@]}" | docker compose exec -T db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD"'
else
  ARGS=(-u"${DB_USER:-root}")
  [ -n "${DB_HOST:-}" ] && ARGS+=(-h"$DB_HOST" -P"${DB_PORT:-3306}")
  zcat "$ARCHIVO" | "${FILTRO[@]}" | "${RENOMBRAR[@]}" | MYSQL_PWD="${DB_PASSWORD:-}" mysql "${ARGS[@]}"
fi
echo "✓ Restauración completa en «$DB_DESTINO». Verifica entrando a la aplicación y revisando los totales."
