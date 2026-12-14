# JEEVA — Security Production Readiness Checklist

Tick every line before a public launch.

## Code (my side; awaiting your approval per batch)
- [ ] Batch 1: OTP brute-force fix (F-01), demo-account guard (F-02), reset OTP not stored (F-07)
- [ ] Batch 2: rate limiting, lockout fixes, enumeration, login CSRF, stock-alert auth, CSV escaping
- [ ] Batch 3: CSP, upload magic bytes, URL/CSS hardening, notes/cart/error hygiene
- [ ] Razorpay webhook built **before** online payment is enabled (F-25)

## Server and configuration (your side)
- [ ] `AUTH_SECRET`, `CRON_SECRET`, `SHIPROCKET_WEBHOOK_TOKEN`: each generated with `openssl rand -base64 48`, stored only in `.env.production` on the server
- [ ] `APP_URL` is the real `https://` domain; site reachable only over HTTPS (Caddy)
- [ ] Port 3000 and PostgreSQL **not** reachable from the internet (compose binds to 127.0.0.1)
- [ ] `ALLOW_INDEXING=true` only on the final domain; `SHOWCASE_TEST_MODELS=false`; `RAZORPAY_ENABLED=false` until approved
- [ ] Run on the production DB and confirm **zero** rows:
  `SELECT email FROM "User" WHERE "isDemo" = true OR email LIKE '%@jeeva.local';`
- [ ] Never run `npm run db:seed` against production
- [ ] Owner 2FA enrolled on first production login; recovery codes stored offline
- [ ] Daily DB backup (`pg_dump -Fc`) + one successful restore test
- [ ] `npm audit --omit=dev` run on your PC; High/Critical reported to me for upgrade
- [ ] Email domain verified in Resend (SPF/DKIM), so security alerts actually arrive

## Before high-volume launch
- [ ] External penetration test (an independent firm)
- [ ] Uptime monitoring on `/api/health`
- [ ] Log retention policy (no PII in logs beyond what's needed)
