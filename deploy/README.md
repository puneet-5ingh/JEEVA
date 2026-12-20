# JEEVA production deployment (Docker + PostgreSQL + reverse proxy)

This stack is intended for a Linux VPS with Docker Engine and the Docker Compose plugin. PostgreSQL is on a private Docker network and is not published to the internet. The Next.js container listens only on 127.0.0.1:3000 on the host; terminate HTTPS at a maintained reverse proxy (Nginx/Caddy) in front of it.

## Before deployment

1. Choose and point your JEEVA domain to the VPS.
2. Install Docker Engine and Docker Compose plugin.
3. Clone the approved release branch/tag on the server. Do not deploy a feature branch with failing checks.
4. Copy `.env.production.example` to `.env.production` and fill real values on the server. Never commit or send secrets in chat.
5. Set a unique strong database password, AUTH_SECRET (32+ random characters), CRON_SECRET, and real HTTPS APP_URL.
6. Configure Razorpay webhooks, Resend sender-domain DNS, Meta WhatsApp Cloud API, Cloudinary and Shiprocket separately. Blank credentials mean the corresponding live integration is not configured.
7. Verify backups and a restore test before accepting customer orders.

Generate secrets on Linux with:
```sh
openssl rand -base64 48
```

## First deployment

```sh
cp .env.production.example .env.production
# Edit .env.production securely; do not commit it.
docker compose --env-file .env.production -f docker-compose.production.yml config
docker compose --env-file .env.production -f docker-compose.production.yml build
docker compose --env-file .env.production -f docker-compose.production.yml up -d
docker compose --env-file .env.production -f docker-compose.production.yml ps
curl -fsS http://127.0.0.1:3000/api/health
```

Migrations are NOT applied automatically. The `migrate` service runs only when you start it on purpose, after a database backup and a review of the migration SQL: `docker compose -f docker-compose.production.yml --env-file .env.production --profile migrate run --rm migrate`. Then start the web service with `docker compose -f docker-compose.production.yml --env-file .env.production up -d web`.

## Reverse proxy

Configure your HTTPS reverse proxy to forward requests to `http://127.0.0.1:3000`, preserve the Host header and forward `X-Forwarded-For` / `X-Forwarded-Proto`. Enable TLS certificates and automatic renewal. Do not expose port 3000 publicly; the Compose binding is loopback-only.

## Upgrade

```sh
git fetch --all --tags
git checkout <approved-release-tag>
docker compose --env-file .env.production -f docker-compose.production.yml build
docker compose --env-file .env.production -f docker-compose.production.yml up -d
docker compose --env-file .env.production -f docker-compose.production.yml ps
curl -fsS http://127.0.0.1:3000/api/health
```

## Backups

Create encrypted off-server backups; a Docker volume is not a backup:
```sh
docker compose --env-file .env.production -f docker-compose.production.yml exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' > jeeva-$(date +%F-%H%M).sql
```
Store backups outside the VPS, encrypt them, restrict access, define retention, and regularly test restoring into a separate database. Do not store customer data dumps in Git.

## Go-live checklist

- [ ] Production domain, HTTPS, renewal and canonical APP_URL verified.
- [ ] Strong unique secrets; no local/demo seed credentials.
- [ ] PostgreSQL not publicly exposed; firewall permits only required ports.
- [ ] Database backup and restore drill completed.
- [ ] Prisma migrations reviewed and deployed.
- [ ] Owner login and recovery procedure tested.
- [ ] Razorpay test and live capture/refund/webhook signature tests completed.
- [ ] COD delivery and actual collection reconciliation tested.
- [ ] Shiprocket pickup, label, tracking, NDR and RTO tested with real account.
- [ ] Resend sender verified; email delivery tested.
- [ ] WhatsApp templates and opt-in tested.
- [ ] Cloudinary upload, access and size limits tested.
- [ ] Checkout, stock concurrency, multi-supplier parcels, cancellations, returns and refunds tested end-to-end.
- [ ] Monitoring, error alerts, log retention and incident contact configured.
- [ ] Legal pages, privacy policy, terms, shipping, cancellation, return/refund and GST/invoice details reviewed.

A successful container build or health endpoint alone does not mean payment, carrier, messaging, legal, or finance integrations are live. Do not enable customer traffic until the checklist is completed.

---

## Advanced hardening runbook (VPS, run once, then review quarterly)

### A. Secrets
1. On the VPS (never on a shared PC or in chat):
   ```sh
   cp .env.production.example .env.production
   bash deploy/generate-secrets.sh .env.production
   ```
   This fills AUTH_SECRET, CRON_SECRET, SHIPROCKET_WEBHOOK_TOKEN and POSTGRES_PASSWORD only where they are blank. Values are never printed. File mode is set to 600.
2. Set `DATABASE_URL=postgresql://<POSTGRES_USER>:<POSTGRES_PASSWORD>@db:5432/<POSTGRES_DB>` using the same password.
3. Set `TRUST_PROXY_HEADERS="true"` (already the default in the example). Without it, every user shares one rate-limit bucket behind the proxy.
4. Rotation: rotating `AUTH_SECRET` signs out all sessions. Rotating `CRON_SECRET` requires updating the scheduler. Rotate any secret that was ever pasted into chat, email or a ticket.

### B. HTTPS (Caddy)
1. Point the domain's A record to the VPS. Open ports 80 and 443 only.
2. Install Caddy 2 and copy `deploy/Caddyfile` to `/etc/caddy/Caddyfile`. Set `APP_DOMAIN` in `/etc/default/caddy` (or the systemd unit), then `sudo systemctl restart caddy`.
3. Verify: `curl -sI https://<domain>` shows HTTP/2, a valid certificate and the HSTS header. Confirm `APP_URL` in `.env.production` is the same `https://` origin.

### C. Firewall and SSH
```sh
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```
- SSH: key-only login (`PasswordAuthentication no` in `/etc/ssh/sshd_config`), `PermitRootLogin no`, then install `fail2ban`.
- Verify from outside: port 3000 and 5432 must be closed. Compose binds the web app to 127.0.0.1 and does not publish PostgreSQL.

### D. Owner 2FA and access
- The Super Admin session is only valid after TOTP verification (`/admin/two-factor`). Enrol on the first production login and store the 10 recovery codes offline.
- Staff accounts (ADMIN role) cannot switch the payment gateway or cancel paid orders. Keep the Super Admin owner account to one person.
- If the owner loses their device, use the recovery codes. Use `scripts/admin-reset-2fa.mjs` only as a last resort, from the server, and record it in the audit log.

### E. Backups (encrypted, off-server)
1. Install `age` on the VPS. Create a key pair once, on a secure machine:
   ```sh
   age-keygen -o /etc/jeeva/age-identity.txt        # private key: keep OFF the server if possible
   age-keygen -y /etc/jeeva/age-identity.txt > /etc/jeeva/age-recipients.txt   # public key only
   ```
   Store the private identity in a password manager as well. Losing it means backups cannot be read.
2. Daily cron (as the deploy user, in the project folder):
   ```
   30 2 * * * bash deploy/backup.sh >> /var/log/jeeva-backup.log 2>&1
   ```
   Optional off-site copy: install `rclone`, configure a remote, and set `OFFSITE_DEST` in the cron line.
3. Monthly restore drill (mandatory before go-live, then monthly):
   ```sh
   bash deploy/restore-test.sh /var/backups/jeeva/<latest>.sql.gz.age /etc/jeeva/age-identity.txt
   ```
   It restores into a scratch database, checks the Order and User tables, drops the scratch database, and never touches live data. Record the date and result.

### F. Monitoring and logs
- Uptime monitor on `https://<domain>/api/health` (alert on 2 consecutive failures).
- Caddy access log rotates at 50 MB and keeps 14 files. Keep application logs free of customer PII beyond what is needed.
- Owner notifications for failed webhooks and background jobs are already in the Admin dashboard. Check them daily.

### G. Before the first customer order
- Complete the go-live checklist above. Any open item keeps `RAZORPAY_ENABLED=false` and the storefront in "Coming soon" for online payments. COD can be used only after its own reconciliation test.
