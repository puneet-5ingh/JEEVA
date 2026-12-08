# JEEVA final-complete release checklist

This branch is a working integration branch. A feature is not considered complete merely because a database model, route, or UI exists. Each item must be exercised end-to-end before release.

## Storefront
- [ ] Responsive luxury storefront and navigation
- [ ] Category, collection, search, filters, sorting and product SEO
- [ ] Product galleries, variants, stock availability and size guides
- [ ] New Arrival-only category animation; static cards otherwise
- [ ] Cart persistence, wishlist and saved-for-later

## Customer
- [ ] Registration, login, logout and protected profile
- [ ] Saved addresses and account-linked order history
- [ ] Guest checkout and customer order tracking
- [ ] Cancellation, return/refund request and support workflow
- [ ] Reviews restricted to verified purchases

## Checkout and payments
- [ ] Server-calculated prices, discounts, taxes and shipping
- [ ] PIN-code serviceability, COD eligibility and delivery estimate
- [ ] COD order placement
- [ ] Razorpay test-mode create, signature verification and webhook idempotency
- [ ] Refund workflow and payment reconciliation

## Owner/admin
- [ ] Role and permission enforcement on every admin API
- [ ] Product/category/collection/content management
- [ ] Stock movements, low-stock alerts and inventory reconciliation
- [ ] Order lifecycle, shipment events and customer notifications
- [ ] Seller records and product-to-pickup-address mapping
- [ ] Seller-wise cost, commission, shipping deductions, ledger and payouts
- [ ] Homepage sections, navigation, banners and store settings

## Integrations
- [ ] Email provider configured and delivery tested
- [ ] WhatsApp Cloud API configured and template delivery tested
- [ ] Shiprocket credentials, serviceability and booking tested in sandbox/account
- [ ] Image storage configured and upload/delete permissions tested

## Release gates
- [x] Clean install from lockfile
- [x] Prisma migrations apply to an empty PostgreSQL database
- [x] Database constraints apply
- [x] TypeScript check passes
- [x] Unit tests pass (Vitest; integration tests are not present/verified)
- [x] Production build succeeds
- [ ] Manual end-to-end COD test succeeds
- [ ] Razorpay test-mode payment and webhook test succeed
- [ ] No secrets, local databases, backups or demo credentials committed
- [ ] Production environment variables and deployment health check verified

## CI evidence
- GitHub Actions run #2 on `final-complete` commit `72edef982a1618892abb17a124945f7f1c910711` completed successfully on 2026-12-08. The `verify` job passed `npm ci`, Prisma generation, migrations, database constraints, TypeScript check, unit tests, and production build. This does not verify manual customer/admin end-to-end flows or live third-party integrations.

## Important
External services cannot be marked operational until real account credentials are configured and a successful test is observed. Never use production customer payments or dispatch real shipments as a test. Never run the destructive `db:fresh` script against production data.
