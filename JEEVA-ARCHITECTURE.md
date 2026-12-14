# JEEVA — Architecture

## Overview
Single Next.js 16 App Router application serving both the storefront and the owner ERP, backed by one PostgreSQL database via Prisma. Server Components query Prisma directly; mutations go through Route Handlers under `src/app/api`. Deployed as a standalone Docker image (`Dockerfile`, `docker-compose.production.yml`).

```
Browser ──► Next.js (RSC pages + Route Handlers) ──► Prisma ──► PostgreSQL
                     │
                     ├─► Resend (email)            [credentials required]
                     ├─► WhatsApp Cloud API        [credentials required]
                     ├─► Cloudinary (signed upload)[credentials required]
                     ├─► Shiprocket API            [lib exists, not wired]
                     └─► Razorpay API              [gated OFF: RAZORPAY_ENABLED]
External cron ──► POST /api/cron/notifications (CRON_SECRET, constant-time check)
```

## Authentication
- **Owner/admin**: `jeeva_owner_session` cookie (httpOnly, SameSite=strict), SHA-256 hashed token in `Session`, 7-day expiry, `role === SUPER_ADMIN` required. Lockout after failed logins.
- **Customer**: `jeeva_customer_session` cookie (httpOnly, SameSite=lax), hashed token, 30 days, `role === CUSTOMER`. Email verification required; 5-attempt lockout for 15 min; OTP hashed, 10-min expiry, 5 attempts, resend throttle.
- **Guest tracking**: HMAC-signed order tracking tokens (`order-tracking.ts`).
- **CSRF**: Origin === APP_URL check on all admin mutations and place-order (completed in this pass via `lib/request-origin.ts`). Customer mutations rely on SameSite=lax cookies plus JSON content type; adding the origin check there is a roadmap item.
- **Role permissions**: `AdminRole.permissions` exists in the schema but is **not enforced**. Only SUPER_ADMIN can sign in to admin. Staff accounts are not yet supported.

## Money
All money is `Decimal(12,2)`; calculations are done in integer paise (`lib/money.ts`). Checkout totals are recalculated on the server from database prices.

## Order pipeline (COD — the launch path)
1. `/api/checkout/quote` → validates the bag, looks up `PincodeServiceability` (an **owner-maintained table**, not live Shiprocket), returns shipping options, `codAvailable` and `onlinePaymentEnabled`.
2. `/api/checkout/place-order` → Zod validation, origin check, idempotency key (unique), Serializable transaction, re-validates stock, price and PIN, conditional `stock >= qty` decrement (cannot oversell), `InventoryMovement` ledger, order/payment(`COD_PENDING`)/history, owner notification, snapshot of seller and pickup address on each `OrderItem`.
3. Shipments are grouped per seller + pickup address (split parcels, one master order).
4. Admin dispatch: courier and AWB are **entered manually**; shipment events are entered manually.
5. COD collection: owner confirms cash received only after `DELIVERED` (audited). No courier-remittance evidence model yet.

## Stock model
Single `stock` counter per variant, decremented at order creation (COD) or after verified capture (Razorpay). There is no separate reserved/committed stock. Every change writes an `InventoryMovement` row.

## Background work
`BackgroundJob` model exists but is unused. Notifications are sent by an externally triggered cron route with per-row claiming (`updateMany` on status). Retries and dead-letter handling are partial.

## Storefront configuration
`SiteSetting` JSON rows drive the header, homepage sections, footer, announcement, home hero, and fashion runway/boutique rail (Storefront Studio). Publishing is immediate; there is no draft/preview/rollback yet.
