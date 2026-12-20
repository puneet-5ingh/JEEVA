#!/usr/bin/env bash
# Encrypted daily PostgreSQL backup for the production Compose stack.
# Requires: docker compose, age (https://age-encryption.org), gzip.
# Optional off-site copy: rclone with OFFSITE_DEST set (e.g. "b2:jeeva-backups").
# Cron example (02:30 daily):  30 2 * * * cd /opt/jeeva && bash deploy/backup.sh >> /var/log/jeeva-backup.log 2>&1
set -euo pipefail

cd "$(dirname "$0")/.."
ENV_FILE=".env.production"
COMPOSE=(docker compose --env-file "$ENV_FILE" -f docker-compose.production.yml)
BACKUP_DIR="${BACKUP_DIR:-/var/backups/jeeva}"
RECIPIENTS="${AGE_RECIPIENTS_FILE:-/etc/jeeva/age-recipients.txt}"
RETAIN_DAYS="${RETAIN_DAYS:-14}"

command -v age >/dev/null || { echo "age is not installed" >&2; exit 1; }
[ -f "$RECIPIENTS" ] || { echo "Missing recipients file $RECIPIENTS (public age key only)" >&2; exit 1; }

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
out="$BACKUP_DIR/jeeva-$(date -u +%Y%m%dT%H%M%SZ).sql.gz.age"

# pg_dump runs inside the db container; credentials come from its own environment.
"${COMPOSE[@]}" exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --no-privileges' \
  | gzip -9 \
  | age -R "$RECIPIENTS" -o "$out"
chmod 600 "$out"

size=$(wc -c < "$out")
if [ "$size" -lt 4096 ]; then
  rm -f "$out"
  echo "Backup suspiciously small ($size bytes); removed. Investigate before relying on backups." >&2
  exit 1
fi
echo "Backup written: $out ($size bytes)"

find "$BACKUP_DIR" -name 'jeeva-*.sql.gz.age' -mtime +"$RETAIN_DAYS" -delete

if [ -n "${OFFSITE_DEST:-}" ]; then
  command -v rclone >/dev/null || { echo "OFFSITE_DEST set but rclone is missing" >&2; exit 1; }
  rclone copy "$out" "$OFFSITE_DEST"
  echo "Off-site copy sent to $OFFSITE_DEST"
fi
