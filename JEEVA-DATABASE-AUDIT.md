# JEEVA — Database Audit

49 models, 54 `@@index` declarations, 10 forward migrations plus `extra_constraints.sql` (CHECK constraints, trigram index).

## Strengths
- Money stored as Decimal, never Float.
- Idempotency: `Order.idempotencyKey`, `SellerLedgerEntry.idempotencyKey`, `BackgroundJob.dedupeKey`, `Notification.dedupeKey` are unique.
- Provider IDs unique: `Payment.providerOrderId/providerPaymentId`, `Refund.providerRefundId`, `Shipment.trackingNumber`; `WebhookEvent @@unique([provider,eventId])`.
- Order snapshots: title, size, colour, price, seller, and pickup address are copied onto `OrderItem`.
- `InventoryMovement` ledger exists; `ShipmentItem` links parcels to order items (split shipments).
- Soft delete on Product (`deletedAt`).

## Findings
| # | Severity | Finding | Recommendation (non-destructive) |
|---|---|---|---|
| D1 | High | `ProductVariant` has only `stock`; no `reservedStock`/`committedStock`. | Additive migration: `reservedStock Int @default(0)` + CHECK `reservedStock >= 0 AND reservedStock <= stock`. Needed before prepaid launch. |
| D2 | High | `ShipmentStatus` lacks NDR / RTO_INITIATED / RTO_IN_TRANSIT / RTO_DELIVERED / CANCELLED. | `ALTER TYPE ... ADD VALUE` migration (forward-only, safe). |
| D3 | High | No COD remittance model (expected, collected, deductions, UTR, date). | New `CodRemittance` + `CodRemittanceLine` tables. |
| D4 | High | `OrderStatus` lacks PARTIALLY_SHIPPED / PARTIALLY_DELIVERED. Order-level status is derived ad hoc from parcels. | Add enum values; centralise aggregation in `shipment-workflow.ts`. |
| D5 | Medium | `Seller.status` is a free `String`, not an enum. | Add a CHECK constraint now; convert to an enum later through an expand/contract migration. |
| D6 | Medium | `ShipmentEvent` has no provider-event dedupe key. | Add `providerEventId String?` + unique `(shipmentId, providerEventId)`. |
| D7 | Medium | `Shipment` has no `providerShipmentId`, `providerOrderId`, `labelUrl`, `manifestUrl`, or `pickupScheduledAt`. | Additive nullable columns for Shiprocket booking. |
| D8 | Medium | `AdminRole.permissions` is a `String[]` that is never read. | Keep it; enforce through a `requirePermission()` helper. |
| D9 | Low | Migration `20261208052407` has no descriptive name. | Leave as is (renaming applied migrations breaks history). Document it. |
| D10 | Info | `ReturnRequest` has no inspection fields (condition, sellable, inspectedBy/at). | Additive columns. |

## Rules (reaffirmed)
- Never run `npm run db:fresh` / `prisma migrate reset` / `db push --accept-data-loss` outside a disposable local database. Consider renaming that script to `db:fresh:LOCAL-ONLY`.
- Production: `pg_dump -Fc` backup → `prisma migrate deploy` on staging → verify → production.
- No schema changes were made in this pass.
