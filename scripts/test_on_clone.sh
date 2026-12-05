#!/usr/bin/env bash
# Ripristina un backup in un Postgres TEMPORANEO isolato (nessuna porta, nessun volume prod),
# applica le migrazioni nuove e verifica che i dati esistenti non cambino.
# Uso: scripts/test_on_clone.sh backups/xxx.bak [--keep]
set -euo pipefail
cd "$(dirname "$0")/.."
BAK="${1:?indica il file .bak}"; KEEP="${2:-}"
NAME=tracking-spese-db-test; NET=tracking-spese-test-net
cleanup(){ [ "$KEEP" = "--keep" ] || { docker rm -f $NAME >/dev/null 2>&1 || true; docker network rm $NET >/dev/null 2>&1 || true; }; }
trap cleanup EXIT
docker rm -f $NAME >/dev/null 2>&1 || true
docker network create $NET >/dev/null 2>&1 || true
docker run -d --name $NAME --network $NET -e POSTGRES_USER=test -e POSTGRES_PASSWORD=test -e POSTGRES_DB=clone postgres:16-alpine >/dev/null
until docker exec $NAME pg_isready -U test -d clone >/dev/null 2>&1; do sleep 1; done; sleep 2
docker exec -i $NAME pg_restore -U test -d clone --no-owner --no-privileges < "$BAK" 2>&1 | grep -v "^$" | head -5 || true
Q(){ docker exec $NAME psql -U test -d clone -At -c "$1"; }
SNAP="select 'tx',count(*),coalesce(sum(amount),0) from transactions union all select 'acc',count(*),0 from accounts union all select 'cat',count(*),0 from categories union all select 'loans',count(*),coalesce(sum(amount),0) from loans union all select 'users',count(*),0 from users order by 1"
Q "$SNAP" > /tmp/clone_before.txt
echo "== prima =="; cat /tmp/clone_before.txt
echo "== migrazioni sul clone =="
MIGDIR="$(mktemp -d)"; cp -r backend/migrations backend/package.json backend/package-lock.json backend/.migrations.json "$MIGDIR"/
docker run --rm --network $NET -v "$MIGDIR:/app" -w /app -e DATABASE_URL="postgresql://test:test@$NAME:5432/clone" node:20-alpine sh -c "npm install --silent --no-audit --no-fund >/dev/null 2>&1; npx node-pg-migrate up"
rm -rf "$MIGDIR" 2>/dev/null || { docker run --rm -v "$MIGDIR:/x" alpine sh -c "rm -rf /x/* /x/.[!.]*"; rmdir "$MIGDIR"; }
Q "$SNAP" > /tmp/clone_after.txt
if diff /tmp/clone_before.txt /tmp/clone_after.txt; then echo "OK: dati esistenti invariati"; else echo "ERRORE: dati cambiati"; exit 1; fi
if [ -n "${CLONE_HOOK:-}" ]; then echo "== hook =="; NET=$NET CLONE_DB="postgresql://test:test@$NAME:5432/clone" bash -c "$CLONE_HOOK"; fi
