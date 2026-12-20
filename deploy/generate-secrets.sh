#!/usr/bin/env bash
# Fills BLANK secret values in .env.production with strong random values.
# Secrets are written to the file only; they are never printed or logged.
# Run on the VPS:   bash deploy/generate-secrets.sh .env.production
set -euo pipefail

ENV_FILE="${1:-.env.production}"
[ -f "$ENV_FILE" ] || { echo "Missing $ENV_FILE. Copy .env.production.example first." >&2; exit 1; }
command -v openssl >/dev/null || { echo "openssl is required." >&2; exit 1; }

fill_if_blank() {
  local key="$1" value="$2" tmp
  tmp="$(mktemp)"
  awk -v k="$key" -v v="$value" 'BEGIN { FS = "=" }
    $1 == k && ($2 == "" || $2 == "\"\"") { print k "=" v; filled = 1; next }
    { print }
    END { exit (filled ? 0 : 3) }' "$ENV_FILE" > "$tmp" && status=0 || status=$?
  if [ "$status" -eq 0 ]; then
    cat "$tmp" > "$ENV_FILE"          # keeps the original file mode/owner
    echo "generated: $key"
  elif [ "$status" -eq 3 ]; then
    echo "skipped (already set or not present): $key"
  else
    rm -f "$tmp"; echo "failed: $key" >&2; exit 1
  fi
  rm -f "$tmp"
}

# base64 (48 random bytes) for app secrets; hex for the DB password so it is safe inside DATABASE_URL.
fill_if_blank AUTH_SECRET "$(openssl rand -base64 48 | tr -d '\n')"
fill_if_blank CRON_SECRET "$(openssl rand -base64 48 | tr -d '\n')"
fill_if_blank SHIPROCKET_WEBHOOK_TOKEN "$(openssl rand -base64 48 | tr -d '\n')"
fill_if_blank POSTGRES_PASSWORD "$(openssl rand -hex 32)"
fill_if_blank SELLER_KYC_ENCRYPTION_KEY "$(openssl rand -base64 32 | tr -d '\n')"

chmod 600 "$ENV_FILE"
echo
echo "Done. Now set DATABASE_URL by hand so it uses the SAME password:"
echo "  DATABASE_URL=postgresql://<POSTGRES_USER>:<POSTGRES_PASSWORD>@db:5432/<POSTGRES_DB>"
echo "Then run: docker compose --env-file $ENV_FILE -f docker-compose.production.yml config"
