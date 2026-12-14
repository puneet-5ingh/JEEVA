# JEEVA — Implementation Roadmap

## Done in pass 8: launch readiness (2026-12-13)
- **Login bug fixed at the root:** "Unable to sign in" was the database missing the new migrations. The admin now shows a clear "Database update required" screen with the fix instead of crashing; the login API explains it in development; `/api/health` reports pending migrations (503) so deployments fail loudly. New **`update-database.bat`** applies migrations safely in one click.
- **Admin → Delivery & policies** (`/admin/store-settings`): bulk-add serviceable PIN codes (paste thousands), toggle delivery/COD per PIN, manage shipping methods (price, free-above, days), edit and publish policies. **Launch blocker removed:** checkout previously had no way to add real PIN codes.
- **Policy pages** `/policies/privacy-policy`, `/terms`, `/shipping-policy`, `/return-refund-policy`: owner-editable (stored in the existing `CmsPage` table, no migration), XSS-safe renderer, linked in every footer and the sitemap. Default text is a template; legal review is required.
- Production compose now passes the new env vars (Razorpay gate, Shiprocket webhook/serviceability, indexing, return window).
- **`DEPLOY-GUIDE-HINDI.md`:** step-by-step local check → VPS (Docker) → HTTPS (Caddy) → cron → backups → first login.
- Typecheck 0 errors, lint 0 errors, 95/95 tests.

## Done in pass 7: Super Admin two-step verification (2026-12-13)
- **Mandatory authenticator 2FA for the owner** (TOTP, RFC 6238; works with Google/Microsoft Authenticator, Authy, 1Password). Password login creates only a *pending* session (10 min) that can reach nothing; every owner page and API requires the second factor on that session. Staff login is unchanged.
- First sign-in after upgrade: enrol the app (setup key + "Open in authenticator" link), confirm with a code, then receive **10 one-time recovery codes** (shown once).
- **Security:** TOTP secret AES-256-GCM encrypted (key from `AUTH_SECRET`); recovery codes stored only as keyed HMAC hashes; code replay blocked; attempts reserved atomically before checking (5 per session, 5 per account across sessions, then a 15-minute lock that kills all pending sessions plus an owner email); session token rotated after 2FA; email alerts on 2FA enabled, new device, recovery-code use and lockout; login history in Security.
- **Recovery:** recovery code → sign in; regenerate codes under Security (needs a current code); lost everything → `npm run admin:reset-2fa -- owner@email --confirm` on the server.
- Migration `20261213140000_admin_two_factor` (additive; signs out existing **owner** sessions once so you enrol).
- An independent security review found no bypass; its 7 hardening findings are fixed. Tests: `totp.test.ts` (RFC 6238 vectors, replay, tamper). All 95 test cases in 12 files pass.
- ⚠️ If `AUTH_SECRET` changes, the authenticator stops working (recovery codes too) → use the reset command.

## Remaining modules from the "final platform" brief (one per round)
1. Customer mobile OTP signup/login/forgot-password via **MSG91** (needs DLT sender ID + templates).
2. Vendor self-service portal (registration → approval, own products/orders/payouts, strict data isolation).
3. Storefront Studio drafts, preview, schedule, version restore; policy pages; maintenance mode.
4. Razorpay webhook (raw-body signature) + refunds API + payment reconciliation (stays OFF until you approve).
5. Integrations control centre (masked secrets, last verification, webhook status) and durable notification jobs.

## Done in pass 6: storefront, staff, coupons, SEO (2026-12-13)
- **3D showcase rail** (`src/components/shop/ShowcaseRail3D.tsx`): a scroll-driven CSS 3D perspective rail on the homepage. The active product is large and lit, neighbours recede; keyboard, touch and reduced-motion supported; swing animation only on New Arrivals. It uses real New Arrivals (3+ with images). Five clearly labelled **test T-shirt models** appear only when `SHOWCASE_TEST_MODELS=true` and are never purchasable. A `.glb` model slot is reserved; real 3D models need your 3D files plus a three.js renderer.
- **Staff & permissions:** owner-only Admin → Staff & permissions (roles, staff accounts, assign/deactivate). Staff log in at the same admin login and see only Orders / Shipping / Returns / Inventory / Support as their role allows. Supplier names, cost, commission, ledger, refunds, sales totals and finance stay hidden. Only the owner can cancel orders. Staff can change their own password. An independent security review found no access leaks; its one real bug (staff signed out after login) and 4 smaller issues are fixed.
- **Coupons:** Admin → Coupons (percentage with max cap, fixed ₹, free shipping, min order, dates, total and per-customer limits; pause/activate, never deleted). The discount is computed only on the server (quote preview + place-order, Serializable transaction, race-safe usage). A cancelled order returns its coupon use. Coupons apply to **COD only** while Razorpay is off. A review found 7 issues; all are fixed.
- **SEO:** `sitemap.xml` (public, non-demo products and categories), `robots.txt` (indexing opt-in via `ALLOW_INDEXING=true`; admin/api/account always blocked), product `generateMetadata` (title, description, canonical, Open Graph), Product JSON-LD (XSS-safe), `metadataBase`.
- Tests: `permissions`, `coupons`, `seo` added. All 82 test cases in 11 files pass.

## Still to do
- **Storefront Studio draft / preview / publish / rollback** and editable nav order (not started; edits still publish immediately).
- Real 3D product models (needs .glb files and three.js), category display/animation-mode editor.
- Durable notification jobs + WhatsApp templates; E2E tests (Playwright); CSP header; staging run with real provider credentials.

## Done in pass 5: supplier ledger + payouts (2026-12-13)
Owner-approved policy: % commission on **selling price** (FIXED = ₹/unit); the shipping deduction is the **shipping the customer paid**, split by line value; the payable is recorded only **after delivery + the return window** with no open return.
- Migration `20261213120000_supplier_ledger_accrual` (additive, nullable, plus a backfill): `OrderItem.supplierAccruedAt` / `settlementModeSnapshot`, `SellerLedgerEntry.quantity` / `settlementModeSnapshot`. Checkout now snapshots the supplier's settlement policy, so later policy changes never re-price old orders.
- `src/lib/finance/supplier-settlement.ts` (pure math, 11 tests), `supplier-ledger.ts` (row-locked, idempotent accrual run; return reversals based on the accrued quantity and capped; excess-deduction release), `supplier-payouts.ts` (DRAFT → APPROVED → PAID, balance re-checked, PAID needs a bank/UPI reference, the ledger debit is written once, an overpaid balance raises a warning).
- Admin → Finance → Supplier settlements: balances, draft/approve/mark-paid/cancel payouts, manual ± adjustments (immutable), ledger history, and a "Record due payables now" button. Cron: `POST /api/cron/supplier-ledger` daily.
- Items needing an owner decision are listed and never auto-paid: no policy, missing cost, a refund without a return, or the order refunded/returned.
- An independent review found 6 issues; all are fixed. All 66 test cases in 8 files pass.

## Done in pass 4: returns pickup + COD remittance (2026-12-13)
- Migration `20261213090000_returns_pickup_cod_remittance` (forward-only, new tables only): `ReturnPickup`, `CodRemittance` (DB CHECK net = collected − deductions), `CodRemittanceLine` (one remittance per parcel, enforced by a unique key).
- **Reverse pickup** (`src/lib/fulfilment/return-pickup.ts`): book, reconcile, assign AWB, sync and cancel for an approved return, from the return card on the order page. The return moves APPROVED → IN_TRANSIT → RECEIVED only on courier scans; an RTO is never treated as received. Inspection, restock and refund stay manual. A compare-and-set claim, a stored generation counter and reconcile-before-retry prevent duplicate pickups.
- **COD remittance** (Admin → Finance → COD remittances): match the courier's remittance to delivered parcels using the bank UTR. COD due is recomputed on the server, and the batch is accepted only when collected − deductions equals the bank credit exactly. A payment becomes COD_COLLECTED only when every parcel is delivered, remitted and fully collected (= grand total). Shortfalls stay pending and alert the owner.
- Manual "COD collected" now needs an evidence note, checks the amount against the order total, and is refused for courier-shipped orders (they must use remittances).
- An independent review found 6 issues; all are fixed. Tests: `returns-cod.test.ts` (8). All 55 test cases in 7 files pass.


## Done in pass 3: P2 Shiprocket fulfilment (2026-12-12)
- Migration `20261212200000_shiprocket_fulfilment` (forward-only, additive, re-runnable): new ShipmentStatus values NDR / RTO_INITIATED / RTO_IN_TRANSIT / RTO_DELIVERED / CANCELLED; provider booking and tracking columns on Shipment; `ShipmentEvent.providerEventKey` (unique per parcel); `PickupAddress.shiprocketPickupLocation`.
- `src/lib/fulfilment/`: `tracking-status.ts` (pure status mapping and no-regression rules), `shiprocket-payload.ts` (exact per-parcel COD money split, payload builder), `booking.ts` (resumable, idempotent, lease-locked booking: create → AWB → pickup; label, manifest, cancel, rebook), `tracking.ts` (applies one event: dedupe, order aggregation, customer/owner notifications), `tracking-sync.ts`, `ndr.ts`.
- APIs: `POST /api/admin/orders/[id]/shipment/courier` (book, label, manifest, sync, cancel, rebook, ndr), `POST /api/webhooks/courier-tracking`, `POST /api/cron/shipments`.
- Checkout: live serviceability checks **every pickup origin → destination** and fails closed (opt-in via `SHIPROCKET_LIVE_SERVICEABILITY`).
- Admin: Courier panel on each parcel (booking state, AWB, label, manifest, sync, cancel, NDR actions, provider errors); pickup address form gains the Shiprocket location field; the shipping centre shows the new statuses.
- Security: four seller/supplier routes accepted requests with **no** Origin header. They now use the strict shared check.
- Customer tracking: labels for the new statuses; internal event notes are stripped.
- Two independent code reviews found 17 issues in total, and all are fixed: duplicate-booking paths (unclear provider replies now reconcile instead of retrying), token-based booking lease, a cancel that cannot race a pickup, out-of-order events never move status, COD parcel amounts fixed at first booking and asserted against the order total, a stable webhook event id, supplier-city scans hidden from customers, manual status edits blocked on courier-managed parcels, and the cron filter no longer skipping manual parcels.
- Webhook path is `/api/webhooks/courier-tracking` (Shiprocket rejects URLs containing "shiprocket").
- Tests: `tracking-status.test.ts` (17), `shiprocket-payload.test.ts` (11). All 47 test cases in 6 files pass (run through a node:test shim in the sandbox; please confirm with `npm test`).

## Next
- **P2 remainder:** reverse pickup for customer returns (Shiprocket return orders), and COD remittance reconciliation (D3).
- P3 → P7 unchanged.

## Done in pass 2 (2026-12-12)
- Origin (CSRF) checks were added to every customer mutation: cart items, addresses, profile, wishlist, support, stock alerts, reviews and order actions (13 handlers). All state-changing APIs except login/logout/register and signed provider callbacks now require Origin === APP_URL. **Open the site at exactly the APP_URL host** (e.g. `http://localhost:3000`, not `127.0.0.1`).
- `db:fresh` now runs `scripts/assert-local-db.mjs` first and refuses any non-localhost database or `NODE_ENV=production`.
- `/design-system` returns 404 in production.
- Added `.gitattributes` (LF normalisation).
- Added `start-jeeva.bat`, a one-command local run (Docker Postgres → `migrate deploy` → constraints → dev server). Flags: `--seed` for demo data, `--prod` for a production build.

## Done in this pass (2026-12-12)
1. **Razorpay launch gate.** Added `lib/payment-flags.ts`. Online payment now requires `RAZORPAY_ENABLED=true` **and** keys. `create-order` returns 503 otherwise. Checkout shows "Coming soon", disables the option, and no longer auto-switches to Razorpay when COD is unavailable. Verify was left ungated on purpose so that any money already captured is still recorded.
2. **CSRF origin checks** were added to the five admin mutation routes that lacked them: home-hero PUT, profile PATCH, security/sessions DELETE, store-announcement PUT, storefront-studio PUT.
3. **Constant-time cron secret** comparison (`secretsMatch`).
4. `RAZORPAY_ENABLED` documented in `.env.example` and `.env.production.example`.
5. `tests/security-gates.test.ts` added (10 assertions; executed with Node in the sandbox and passing).
6. Six audit documents written.

## Next, in priority order (each is a separate PR for review)

**P1 — data integrity and safety**
- Add `.gitattributes`, normalise line endings, and commit the `next dev` tsconfig changes so diffs become reviewable.
- Rename `db:fresh` → `db:fresh:LOCAL-ONLY` and add a guard that refuses non-localhost `DATABASE_URL`.
- Add origin checks to the customer mutation routes (addresses, profile, wishlist, support, reviews, order actions, auth).
- Integration tests on a disposable Postgres: idempotent place-order retry, 20 concurrent orders for the last unit (expect exactly one success), cancellation restock, and ownership checks.
- Block `/design-system` in production.

**P2 — Shiprocket fulfilment** (blocked by credentials for live verification)
- Migrations D2, D6, D7.
- Wire `checkout-serviceability.ts` into quote and place-order per pickup origin, failing closed.
- Booking service: create order → assign AWB → label → pickup → manifest, with an idempotency key per shipment and reconcile-before-retry.
- `/api/webhooks/courier-tracking` (secret header, dedupe, no status regression) and a tracking-sync job.
- NDR, RTO and reverse-pickup workflows.

**P3 — Finance**
- Automatic supplier ledger entries on delivery, return and RTO under the selected `SupplierSettlementMode`.
- COD remittance tables (D3) and a reconciliation UI that requires a UTR or evidence.
- Payout approve → mark-paid with a reference.

**P4 — Staff and permissions:** `requirePermission()`, staff invites, and stricter finance permissions.

**P5 — Storefront:** Storefront Studio draft/preview/publish/rollback; nav ordering; display/animation mode enums; the 3D rail (add `three` + `@react-three/fiber`, GLB assets, a 2D mobile fallback, and five labelled test T-shirt models kept out of inventory).

**P6 — Notifications:** move to `BackgroundJob` with locking, backoff and dead-letter; WhatsApp templates; consent preferences.

**P7 — Coupons, promotions, flash sales, SEO settings, reports. Then E2E (Playwright), CSP, and the staging run.**

## Owner approvals needed
- Supplier settlement formula per supplier.
- Return window (currently `CUSTOMER_RETURN_WINDOW_DAYS`, default 7).
- When to set `RAZORPAY_ENABLED=true`.
- Merging and deploying anything.
