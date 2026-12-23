#!/bin/sh
# Daily PostgreSQL backup for the production Compose stack (custom-format pg_dump).
# Uses the Compose service name "db", so it keeps working when container names change.
# An empty or tiny dump counts as a failure: it is removed and the script exits with an error.
# Cron (02:30 UTC = 08:00 IST):
#   30 2 * * * cd /opt/jeeva/app && sh deploy/backup-db.sh >> /var/log/jeeva-db-backup.log 2>&1
set -eu

cd "$(dirname "$0")/.."
DIR="${BACKUP_DIR:-/var/backups/jeeva}"
KEEP_DAYS="${KEEP_DAYS:-14}"
umask 077
mkdir -p "$DIR"
chmod 700 "$DIR"

out="$DIR/jeeva_$(date -u +%Y-%m-%d_%H-%M-%S).dump"
tmp="$out.partial"
trap 'rm -f "$tmp"' EXIT

docker compose --env-file .env.production -f docker-compose.production.yml \
  exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$tmp"

size=$(wc -c < "$tmp")
if [ "$size" -lt 4096 ]; then
  echo "$(date -u '+%F %T') BACKUP FAILED: dump is only $size bytes" >&2
  exit 1
fi
mv "$tmp" "$out"
chmod 600 "$out"
echo "$(date -u '+%F %T') backup ok: $out ($size bytes)"

# Keep the last $KEEP_DAYS days of good backups.
find "$DIR" -name 'jeeva_*.dump' -mtime +"$KEEP_DAYS" -delete
