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
