# JEEVA — luxury fashion e-commerce (India)

**Status: Phase 1 of 10 — foundation (project, design system, database, seed).**
Customer accounts, cart/checkout, Razorpay, admin panel, image editor, notifications and shipping arrive in the next phases. Nothing here pretends to be live: every integration is documented and stays "not configured" until you add credentials.

## Run locally (Windows PowerShell)

Open the **`jeeva` folder itself** in VS Code (File > Open Folder) and use its terminal (Ctrl + `). The prompt must end with `\jeeva>`.

```powershell
docker compose up -d                  # PostgreSQL on port 5434 (start Docker Desktop first)
copy .env.example .env                # then open .env and set AUTH_SECRET to random text of 32+ characters
npm install                           # also runs `prisma generate`
npx prisma migrate dev --name init    # creates the tables
npm run db:constraints                # adds database-level safety checks (stock cannot go negative, etc.)
npm run db:seed                       # optional demo data (development only)
npm run dev                           # http://localhost:3000
```

Start over: `npm run db:fresh`. Checks: `npm run typecheck`, `npm test`, `http://localhost:3000/api/health`.
Design reference page: `http://localhost:3000/design-system`.

> Keep the project **outside OneDrive** (for example `C:\dev\jeeva`). OneDrive locks files in `node_modules` and breaks Prisma.

## Demo accounts (password = `SEED_PASSWORD` in `.env`)

| Email | Role |
|---|---|
| owner@jeeva.local | SUPER_ADMIN |
| manager@jeeva.local | ADMIN, restricted "Order Manager" permissions |
| customer@jeeva.local | CUSTOMER |

Seed rows are flagged `isDemo = true`; demo product titles end in "(demo)". The seed refuses to run when `NODE_ENV=production`.

## Credentials you will need later (all optional now)

| Feature | Variables | Where to get them |
|---|---|---|
| Razorpay (test mode) | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Razorpay Dashboard > Settings > API Keys (Test Mode) |
| Owner email | `RESEND_API_KEY`, `EMAIL_FROM`, `OWNER_EMAIL` | resend.com |
| Owner WhatsApp | `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `OWNER_WHATSAPP` | Meta for Developers > WhatsApp Cloud API |
| Shiprocket | `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD` | Shiprocket API user |
| Image storage | `CLOUDINARY_*` | cloudinary.com |

## Rules already built in

- **Public visibility:** every storefront query spreads `publicProductWhere` (`src/lib/catalog.ts`). Draft/archived/deleted products never appear; a draft is seeded to prove it.
- **Money:** `Decimal(12,2)` in the database, `Prisma.Decimal` in code, integer paise for Razorpay.
- **No client-trusted prices:** `CartItem` stores no price; checkout re-reads prices on the server.
- **Idempotency:** unique `Payment.providerPaymentId`, `WebhookEvent(provider, eventId)`, `Order.idempotencyKey`, `Notification.dedupeKey`.
- **Order lifecycle:** the 12 statuses from the brief, with an append-only `OrderStatusHistory` timeline.
- **No invented tracking:** `Shipment` data comes only from the admin or the courier; delivery dates are labelled estimates (`src/lib/delivery.ts`).
- **Notification outbox:** `Notification` rows carry status, attempts and next-retry time for email and WhatsApp.

## Brand

Edit copy in `src/config/brand.ts`. Starter logo: `public/brand/jeeva-logo.svg` and favicon `src/app/icon.svg`. Replace them with final artwork when you have it.

## Not yet verified

Written without network access. `npm install`, migrations, seed, typecheck and tests have not been run by me. Paste any error and I'll fix it.


## Storefront navigation and content

The customer storefront uses a shared responsive header and footer from `src/components/store/StoreChrome.tsx`. The owner/admin routes intentionally keep their own admin layout. The home page links to category browsing, new arrivals, best sellers, search, order tracking, cart, checkout, the brand story and contact page.

Optional customer support display values can be set in `.env` using `NEXT_PUBLIC_SUPPORT_EMAIL` and `NEXT_PUBLIC_SUPPORT_WHATSAPP` (international phone digits only for WhatsApp). Do not put private credentials in `NEXT_PUBLIC_` variables.


## Order operations: refunds, COD and notifications

The owner order detail page includes Razorpay refund submission, manual COD refund recording, COD cash reconciliation after delivery, return review and the supplier snapshots recorded at checkout. Razorpay refunds are submitted through the live API and remain pending until the gateway confirms processing. Never record a COD refund until the bank transfer has actually been made and its UTR/reference is available.

The owner order list supports filters, 25-row pagination and CSV export (up to 5,000 matching orders per export).

### Customer email and WhatsApp delivery worker

Order status, shipment, return and refund events are written to the notification outbox. The worker is available at `POST /api/cron/notifications`; it sends email through Resend and WhatsApp text through the Meta WhatsApp Cloud API, retries temporary failures with backoff and stops after five attempts. It does not send in-app owner notifications.

Configure `RESEND_API_KEY`, `EMAIL_FROM`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, and a strong `CRON_SECRET` in the production environment. Then schedule a server cron job to POST to `https://YOUR_DOMAIN/api/cron/notifications` every 5 minutes with header `Authorization: Bearer YOUR_CRON_SECRET`. Do not expose the cron secret in client-side code. A successful API response reports sent, failed and skipped counts.

The worker marks a channel `SKIPPED` when its provider credentials are absent; configure credentials before enabling the scheduled job. WhatsApp delivery is subject to Meta template/session rules and recipient opt-in.


## Customer account and self-service workflows

- Customer signup creates an email verification OTP (10-minute expiry, attempt limits and resend throttling). Customer login is blocked until email verification succeeds.
- Password reset uses a short-lived email OTP; successful reset revokes existing customer sessions.
- On sign-in, a guest shopping cart is merged into the customer's account cart with stock-safe quantity caps.
- Customers can manage up to 10 saved addresses from their account.
- Account activity includes signed-in recently viewed products and search history.
- Customers can request cancellation before shipment. Stock is restored only when the order workflow actually reserved it; a captured payment still requires owner-reviewed refund handling.
- Delivered orders can receive return/exchange requests within `CUSTOMER_RETURN_WINDOW_DAYS` (default 7, configurable 0–30 days from confirmed shipment delivery). Requests remain subject to owner review; no refund or replacement is falsely marked complete.
- Customers can view order items, payment/refund status, order timeline and a printable invoice page. Use browser Print → Save as PDF; the invoice only displays tax data recorded on the order.
- Support tickets allow customer replies until the ticket is resolved or closed.
- Back-in-stock subscriptions use the `StockAlert` model. The notification cron queues email and only queues WhatsApp when the customer explicitly opted in.

Deploy the new `StockAlert` migration with `npm run db:deploy` before deploying the app version that uses stock alerts. Configure `CUSTOMER_RETURN_WINDOW_DAYS` according to the published store return policy. Customer email OTP and invoice email delivery require the Resend settings documented above.


## Supplier settlement policy (December 2026)

Each supplier has an owner-selected settlement policy:
- `FULL_ACTUAL_COST`: supplier receives the full recorded actual product cost; shipping and JEEVA commission are not deducted from that supplier payable.
- `DEDUCT_SHIPPING_AND_COMMISSION`: shipping deduction and JEEVA commission are deducted from the recorded actual product cost.

The policy is stored per supplier and can be changed by the owner in Admin → Seller Management. Existing suppliers remain unconfigured until the owner chooses a policy; do not prepare or pay a settlement for an unconfigured supplier. Apply the migration with `npm run db:deploy` before deploying this version.

This change adds the supplier policy control and database field. It does not silently rewrite historical order snapshots, create payouts, or mark any payout as paid. Settlement calculation/posting must consume the chosen policy and retain an order-level policy snapshot before automated supplier payouts are enabled.
