#!/usr/bin/env bash
# Resumen del trabajo REAL de cada integrante, tomado de la historia de Git. Sirve para la sustentación.
#   scripts/evidencia-git.sh [rama]      (por defecto la rama actual)
# Si los nombres/correos salen repetidos, unifícalos con un archivo .mailmap (ver docs/10-plan-de-equipo-y-git.md).
set -euo pipefail
RAMA="${1:-HEAD}"
git rev-parse --git-dir >/dev/null 2>&1 || { echo "Esto no es un repositorio Git"; exit 1; }

echo "== Commits por integrante =="
git shortlog -sne "$RAMA"
echo
echo "== Líneas añadidas / eliminadas y archivos distintos tocados, por integrante =="
printf "%-28s %8s %9s %9s %10s\n" "Integrante" "Commits" "+Líneas" "-Líneas" "Archivos"
git log "$RAMA" --no-merges --format='@@%aN' --numstat | awk '
  /^@@/ { autor = substr($0, 3); commits[autor]++; next }
  NF == 3 && $1 != "-" { add[autor] += $1; del[autor] += $2; archivo[autor SUBSEP $3] = 1 }
  END {
    for (k in archivo) { split(k, p, SUBSEP); distintos[p[1]]++ }
    for (a in commits) printf "%-28s %8d %9d %9d %10d\n", a, commits[a], add[a], del[a], distintos[a]
  }' | sort -k2 -nr
echo
echo "== Áreas del proyecto que toca cada integrante (commits por carpeta) =="
git log "$RAMA" --no-merges --format='@@%aN' --name-only | awk '
  /^@@/ { autor = substr($0, 3); next }
  NF { split($0, r, "/"); area = (r[1] == "backend" || r[1] == "frontend") ? r[1] "/" r[2] : r[1]; visto[autor SUBSEP area] = 1 }
  END { for (k in visto) { split(k, p, SUBSEP); print p[1] ": " p[2] } }' | sort | awk -F': ' '{ a[$1] = a[$1] " " $2 "," } END { for (i in a) print i " →" a[i] }'
echo
echo "== Ramas y PRs fusionados (commits de merge) =="
git log "$RAMA" --merges --format='%h %aN: %s' | head -30
