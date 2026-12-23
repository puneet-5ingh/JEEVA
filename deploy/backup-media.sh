#!/usr/bin/env sh
# Daily backup of uploaded photos and videos (the jeeva-media volume), kept for 14 days.
# Run from the app folder:  sh deploy/backup-media.sh
# Cron (03:30 server time):  30 3 * * * cd /opt/jeeva/app && sh deploy/backup-media.sh >> /var/log/jeeva-media-backup.log 2>&1
set -eu
cd "$(dirname "$0")/.."
BACKUP_DIR="${BACKUP_DIR:-/root/backups}"
RETAIN_DAYS="${RETAIN_DAYS:-14}"
mkdir -p "$BACKUP_DIR"
out="$BACKUP_DIR/jeeva-media-$(date +%F).tar.gz"
docker compose --env-file .env.production -f docker-compose.production.yml exec -T web tar czf - -C /var/lib/jeeva/media . > "$out"
chmod 600 "$out"
echo "Media backup written: $out ($(wc -c < "$out") bytes)"
find "$BACKUP_DIR" -name 'jeeva-media-*.tar.gz' -mtime +"$RETAIN_DAYS" -delete
