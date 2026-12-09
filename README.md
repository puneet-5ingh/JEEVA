# JEEVA — Luxury Fashion Commerce Platform

JEEVA is a Next.js + Prisma + PostgreSQL e-commerce project for an India-focused luxury fashion store. This release candidate consolidates the current storefront, customer account, checkout, owner/admin operations, supplier controls and quality-check workflow.

> **Release status:** candidate build. Typecheck, unit tests and production build have passed on the commerce branch as reported by the developer. The consolidated release branch is undergoing an independent GitHub Actions run. Not every third-party integration or end-to-end ERP workflow is production-verified.

## Stack

- Next.js 15 / React 19 / TypeScript
- Prisma ORM 6 / PostgreSQL
- Tailwind CSS
- Razorpay integration points (test keys first)
- Resend email and Meta WhatsApp notification worker integration points
- Shiprocket integration configuration points

## Run locally — Windows PowerShell

Prerequisites: Node.js 20.11+ (Node 24 recommended), npm, Git and Docker Desktop.

Clone the consolidated release branch into a new folder. This does not overwrite any existing local work:

```powershell
Set-Location C:\dev
git clone --branch release/jeeva-final-2026-12-09 https://github.com/puneet-5ingh/JEEVA.git jeeva-final
Set-Location C:\dev\jeeva-final
```

Start PostgreSQL (the included Docker Compose config maps host port 5434):

```powershell
docker compose up -d
```

Create local environment settings:

```powershell
Copy-Item .env.example .env
```

Open `.env` and set at minimum:
- `DATABASE_URL` to the local PostgreSQL URL (default example uses port 5434)
- `APP_URL=http://localhost:3000`
- `AUTH_SECRET` to a unique random value of at least 32 characters
- `SEED_PASSWORD` to a strong local-only password if using demo seed accounts

Install, migrate and start:

```powershell
npm ci
npx prisma generate
npm run db:deploy
npm run db:constraints
npm run db:seed
npm run dev
```

Open:
- Storefront: http://localhost:3000
- Admin: http://localhost:3000/admin
- Design system: http://localhost:3000/design-system
- Health check: http://localhost:3000/api/health

If the database is empty and the migration history has not been initialized, use the project's existing migrations as committed; do not run `db:fresh` against any database containing real customer/order data. `db:fresh` resets and deletes database contents.

## Local quality checks

```powershell
npx prisma validate
npm run typecheck
npm test
npm run build
```

GitHub Actions also runs Prisma validation, typecheck, unit tests, production build and packages a source ZIP when all checks pass.

## Current implemented areas

### Storefront and customer
- Luxury JEEVA storefront, product/category browsing, product detail, search, cart and wishlist.
- Customer registration/login, email verification and password-reset endpoints.
- Saved addresses, order history, account activity and order tracking.
- Checkout quote/place-order routes and Razorpay create/verify API routes.
- Customer invoice, support, cancellation and return-request entry points.

### Owner/admin
- Owner-gated admin dashboard and catalogue/order/supplier management.
- Supplier records, pickup-address mapping and per-supplier settlement policy selection.
- Customer, inventory, finance, shipping, returns, support and notification read views.
- Order status, shipment dispatch/event, COD collection, refund and return APIs.
- Return inspection requires an explicit restock decision; approved sellable returned quantity is recorded through an inventory movement.
- Demo orders are protected from admin order-status mutation.

### Business safeguards
- Checkout reads prices and stock server-side.
- Money uses database decimal values; Razorpay uses paise.
- Idempotency protections exist for key order/payment/webhook/notification flows.
- Supplier identity and pickup information are internal and must not be exposed to customers.
- Supplier settlement policy is owner-selected. No automatic payout is marked paid.
- Missing third-party credentials must remain visibly unconfigured; never simulate a successful provider transaction.

## Important incomplete / staging-only workflows

The following must not be treated as complete or live until implemented and tested:
- Multi-supplier orders split into independently dispatched parcel shipments with unified customer tracking.
- Complete end-to-end return → refund → inventory → ledger reconciliation.
- Full supplier payable calculation, payout approval/payment and reconciled net-profit reporting.
- Full write interfaces for customer CRM, inventory stocktake/transfer, support replies and notification retries.
- Live Shiprocket booking/webhooks and real courier tracking.
- Live Razorpay, email, WhatsApp and Cloudinary provider verification with real credentials.
- Full integration/e2e tests against a dedicated staging database and payment/shipping sandboxes.

## Environment variables

See `.env.example`. Never commit `.env` or put private credentials in `NEXT_PUBLIC_*` variables.

- Razorpay: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- Email: `RESEND_API_KEY`, `EMAIL_FROM`, `OWNER_EMAIL`
- WhatsApp: `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `OWNER_WHATSAPP`
- Shiprocket: `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`
- Cloudinary: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- Scheduled notification worker: `CRON_SECRET`

Use provider test credentials in staging first. Configure scheduled notification processing only after securing the cron endpoint and verifying provider settings.

## Safety

- Keep production credentials and customer data out of Git.
- Back up PostgreSQL before migrations.
- Never use demo seed accounts or demo records as live transactions.
- Never mark a refund, COD collection or supplier payout complete until the actual external funds movement has been verified.
- Keep PRs draft until the CI run and staging workflows are reviewed.
