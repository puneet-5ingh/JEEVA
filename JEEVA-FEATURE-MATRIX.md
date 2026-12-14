# JEEVA — Feature Matrix

Legend: **A** implemented and tested · **B** implemented, not provider-verified · **C** partial · **D** missing · **E** blocked by credentials or approval.

"Tested" means covered by an automated test that ran. Today only money, delivery-date, shipment-workflow and the new security-gate helpers have unit tests. There are **no integration or E2E tests**, so almost nothing qualifies as A.

## Storefront
| Feature | Status | Notes |
|---|---|---|
| Brand identity, announcement, hero copy | C | Rendered from Storefront Studio and home-hero settings. Verify that the copy matches the brief. |
| Header nav with show/hide (Home, Shop All, New, Best, Sale, Search, Account, Track, Bag) | C | Visibility is editable; ordering is not. |
| Category hierarchy (DB-driven, nested) | C | Category admin and seed exist; the full tree from the brief needs a seed review. |
| Homepage sections (trust, categories, arrivals, best sellers, featured) | C | Editorial, promo and trending sections are missing; no draft or preview. |
| Listing filters (category, brand, price, size, colour, availability, sort) | C | Verify each filter against real data. |
| Product page (gallery, variants, size guide, reviews, related, wishlist) | C | PIN check exists on checkout, not the PDP. |
| 3D horizontal product rail | C | CSS 3D perspective rail on the homepage with labelled test models; real .glb models need 3D files + three.js |
| Animation rules (New Arrival only; others static) | C | Category display/animation modes need an admin-editable enum. |
| Reduced-motion support | C | Needs an audit per component. |

## Customer
| Feature | Status |
|---|---|
| Register, email OTP verify, login, logout, lockout | B (email) |
| Password reset by OTP | B |
| Google sign-in | D (intentionally unconfigured) |
| Addresses, profile, order history and detail, invoice | C |
| Cancellation (pre-dispatch), return/exchange request (item, quantity, window) | C |
| Wishlist, back-in-stock alerts, support tickets, reviews | C |
| Notification preferences, marketing consent, privacy controls | D |
| Guest checkout and signed tracking link | C |

## Cart and checkout
| Feature | Status |
|---|---|
| Guest cart, merge on login, save for later | C |
| Server-side totals, idempotent COD order, oversell-proof stock decrement | C (logic sound; no concurrency test) |
| Coupons (%, fixed, free shipping; limits; server-side) | C (COD only; logic unit-tested) |
| GST and tax breakdown | C |
| Live courier serviceability (every pickup origin, fail-closed) | B (opt-in; manual PIN table by default) |
| Razorpay | E (gated OFF in this pass) |

## Operations and ERP
| Feature | Status |
|---|---|
| Seller CRUD, verification guard, pickup addresses, product mapping | C |
| Supplier privacy on the storefront | A (audited: no seller or pickup fields reach customer routes) |
| Inventory adjust with ledger, low-stock | C (no reservations, stocktake or transfers) |
| Order status transitions (whitelisted, audited) | C |
| Split shipments per seller/pickup with exact per-parcel COD amounts | C (allocation unit-tested) |
| Shiprocket booking, AWB, label, pickup, manifest, cancel/rebook (idempotent, reconcile-before-retry) | B |
| Tracking webhook + scheduled sync, NDR actions, RTO tracking | B |
| Reverse pickup for returns (courier-driven return status) | B |
| COD collection confirmation | C |
| COD remittance reconciliation (bank UTR, exact match, shortfall tracking) | C (logic unit-tested; needs a real remittance run) |
| Refunds (record, reconcile) | C |
| Return inspection and restock decision | C |
| Supplier ledger and payouts with selectable policy | C (automatic accrual, reversals, payouts; math unit-tested; needs one real end-to-end run) |
| Dashboard metrics from real data | C |
| Staff accounts and role permissions | C (security-reviewed; permission logic unit-tested) |
| Audit logs | C (17 write sites; not universal) |
| Storefront Studio draft / preview / rollback | D |
| Durable jobs (locking, backoff, dead-letter) | C |
| Coupons, promotions, flash sales, SEO settings, reports | D / C |

## Platform
| Item | Status |
|---|---|
| TypeScript strict check | A (0 errors, 2026-12-12) |
| ESLint | A (0 errors, 19 warnings) |
| Unit tests | C (could not run in the audit sandbox; run `npm test` locally) |
| Security headers | C (CSP missing) |
| CI workflows | C (2 workflows; previous green run on `final-complete`) |
