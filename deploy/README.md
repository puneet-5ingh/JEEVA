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

The one-shot `migrate` service applies checked-in Prisma migrations before the web service starts. Review migration SQL and take a database backup before every release.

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
