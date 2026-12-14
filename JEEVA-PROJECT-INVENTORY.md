# JEEVA — Project Inventory

Audit date: 2026-12-12 · Branch: `feature/fashion-boutique-rail-admin` · HEAD: `6c16eb0`

## Stack
Next.js 16.5 (App Router) · React 19 · TypeScript 5.7 (strict) · Tailwind 3.4 · Framer Motion 11 · Prisma 6 / PostgreSQL · Zod 4 · bcryptjs · Vitest 5. No three.js / React Three Fiber installed.

## Size
175 source files under `src/` · 47 pages · 58 API routes · 49 Prisma models · 10 migrations · 4 test files (3 existing + 1 added in this pass).

## Storefront pages
`/` · `/categories` · `/category/[slug]` · `/collections/[slug]` (new-arrivals, best-sellers…) · `/sale` · `/search` · `/products/[slug]` · `/cart` · `/checkout` · `/wishlist` · `/track` · `/support` · `/contact` · `/about` · `/design-system` (internal, should be blocked in production)

## Customer account pages
`/account` · `/account/login` · `/account/orders` · `/account/orders/[id]` · `/account/activity`

## Admin pages (`/admin/*`)
dashboard · announcement · categories · customers (+detail) · fashion-runway · finance · home-hero · integrations · intelligence · inventory · login · notifications · operations · orders (+detail) · products · profile · readiness · returns · security · seller-products · sellers · shipping · shipping/pickup-addresses · storefront-studio · support

## API routes
Admin (34): auth login/logout, categories (+bulk, +[id]), customers ([id], export), global-search, home-hero, integrations/health, inventory/adjust, media/upload, orders (export, status, shipment, shipment/events, refunds, refund reconcile, returns, cod-collection), pickup-addresses, products (+bulk, +[id]), profile, security/sessions, seller-products, sellers (+[id], +pickup-addresses), store-announcement, storefront-studio, support/[id]

Customer/public (24): cart/items, checkout (quote, place-order, razorpay create-order, razorpay verify), cron/notifications, customer (addresses, auth ×5, orders actions/invoice, profile, stock-alerts, support, wishlist), health, orders/track, products/[id]/reviews, store (announcement, navigation), storefront-studio

## Libraries (`src/lib`)
catalog, checkout-serviceability (Shiprocket — **unused**), customer-auth, customer-verification-email, db, delivery, env, money, order-notifications, order-tracking (HMAC tokens), owner-auth, pickup-address-validation, razorpay, shipment-workflow, shiprocket, validation, **payment-flags (new)**, **request-origin (new)**

## Branches
4 local, 39 remote feature/fix branches. Many appear already merged into this line of work; a branch-reconciliation pass is required before opening the final PR (see roadmap).

## Repository hygiene
- `.env` exists locally and is correctly git-ignored.
- ~220 files show as modified in `git status`, but the diff is line-ending/formatting only (CRLF + Prisma format). `tsconfig.json` was auto-rewritten by `next dev` (`jsx: react-jsx`, `.next/dev/types`). Recommend adding `.gitattributes` (`* text=auto eol=lf`) and committing once.
- `package.json` still contains the destructive `db:fresh` script. It must never be run against staging/production.
- Multiple legacy report files (`FINAL-*.txt`, `*-REPORT.txt`) overlap; consolidate into these JEEVA-*.md docs.
