#!/usr/bin/env bash
# Backup completo del DB di produzione (pg_dump custom format + verifica).
# Uso: scripts/backup_db.sh [etichetta]   -> backups/<etichetta>_YYYYMMDD.bak
set -euo pipefail
cd "$(dirname "$0")/.."
LABEL="${1:-pre_wealth_upgrade}"
OUT="backups/${LABEL}_$(date +%Y%m%d).bak"
mkdir -p backups
docker exec tracking-spese-db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$OUT"
docker exec -i tracking-spese-db pg_restore --list < "$OUT" > /dev/null
echo "OK backup: $OUT ($(du -h "$OUT" | cut -f1))"
