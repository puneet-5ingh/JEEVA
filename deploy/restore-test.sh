#!/usr/bin/env bash
# Restore drill: restores one encrypted backup into a SCRATCH database and checks it.
# Never touches the live database. Run monthly and after any backup-script change.
# Usage: bash deploy/restore-test.sh /var/backups/jeeva/jeeva-<stamp>.sql.gz.age [/etc/jeeva/age-identity.txt]
set -euo pipefail

BACKUP="${1:?usage: restore-test.sh <backup.sql.gz.age> [identity-file]}"
IDENTITY="${2:-/etc/jeeva/age-identity.txt}"
cd "$(dirname "$0")/.."
COMPOSE=(docker compose --env-file .env.production -f docker-compose.production.yml)
SCRATCH="jeeva_restore_test_$(date +%s)"

cleanup() { "${COMPOSE[@]}" exec -T db sh -c "dropdb -U \"\$POSTGRES_USER\" --if-exists $SCRATCH" >/dev/null 2>&1 || true; }
trap cleanup EXIT

"${COMPOSE[@]}" exec -T db sh -c "createdb -U \"\$POSTGRES_USER\" $SCRATCH"
age -d -i "$IDENTITY" "$BACKUP" | gunzip \
  | "${COMPOSE[@]}" exec -T db sh -c "psql -q -v ON_ERROR_STOP=1 -U \"\$POSTGRES_USER\" -d $SCRATCH"

orders=$("${COMPOSE[@]}" exec -T db sh -c "psql -tA -U \"\$POSTGRES_USER\" -d $SCRATCH -c 'SELECT count(*) FROM \"Order\"'")
users=$("${COMPOSE[@]}" exec -T db sh -c "psql -tA -U \"\$POSTGRES_USER\" -d $SCRATCH -c 'SELECT count(*) FROM \"User\"'")
echo "Restored copy: orders=$orders users=$users"
[[ "$orders" =~ ^[0-9]+$ ]] || { echo "Restore check failed: Order table not readable" >&2; exit 1; }
echo "Restore drill OK. Record the date and result in your ops log."
