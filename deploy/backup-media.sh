#!/usr/bin/env sh
# Daily backup of uploaded photos and videos (the jeeva-media volume), kept for 14 days.
# Photos are already compressed (WebP/MP4), so the archive is not gzipped again: far less CPU.
# Runs at the lowest CPU priority, at night when traffic is lowest.
# Run from the app folder:  sh deploy/backup-media.sh
# Cron (server clock is UTC; 22:00 UTC = 03:30 IST):
#   0 22 * * * cd /opt/jeeva/app && sh deploy/backup-media.sh >> /var/log/jeeva-media-backup.log 2>&1
set -eu
cd "$(dirname "$0")/.."
BACKUP_DIR="${BACKUP_DIR:-/root/backups}"
RETAIN_DAYS="${RETAIN_DAYS:-14}"
umask 077
mkdir -p "$BACKUP_DIR"
out="$BACKUP_DIR/jeeva-media-$(TZ=Asia/Kolkata date +%F).tar"
docker compose --env-file .env.production -f docker-compose.production.yml \
  exec -T web sh -c 'if command -v nice >/dev/null 2>&1; then exec nice -n 19 tar cf - -C /var/lib/jeeva/media .; else exec tar cf - -C /var/lib/jeeva/media .; fi' > "$out"
chmod 600 "$out"
echo "$(TZ=Asia/Kolkata date '+%F %T IST') Media backup written: $out ($(wc -c < "$out") bytes)"
find "$BACKUP_DIR" -name 'jeeva-media-*.tar*' -mtime +"$RETAIN_DAYS" -delete
