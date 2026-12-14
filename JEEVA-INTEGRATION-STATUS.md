# JEEVA — Integration Status

Nothing is marked operational without an observed successful provider call. **None were observed during development.** The build sandbox had no credentials and no outbound access, so I could not read Shiprocket's live API docs either. Request/response field names follow Shiprocket's documented v1 external API and must be confirmed with one real test booking.

| Provider | What's built | Status |
|---|---|---|
| **Shiprocket** | Live multi-origin serviceability (opt-in), order creation, AWB, label, pickup, manifest, cancel, rebook, tracking webhook, scheduled tracking sync, NDR re-attempt/RTO actions, RTO tracking, multi-parcel order aggregation | **B: implemented, not provider-verified** |
| **Razorpay** | create order, signature verify, payment fetch; gated by `RAZORPAY_ENABLED` | **E: blocked** ("Coming soon") |
| **Resend (email)** | registration OTP, reset, notifications | **B** |
| **WhatsApp Cloud API** | free-text send via cron | **B.** Business-initiated messages need approved **templates** before launch. |
| **Cloudinary** | signed upload | **B** (secure delete not built) |
| **Google sign-in** | none | **D** (intentionally unconfigured) |

## Shiprocket go-live checklist (do these in order on staging)
1. Create an **API user** in Shiprocket (Settings → API) and set `SHIPROCKET_EMAIL` / `SHIPROCKET_PASSWORD`.
2. In Shiprocket → Settings → Pickup Addresses, register each supplier location. In JEEVA → Admin → Shipping → Pickup addresses, paste the **exact nickname** into "Shiprocket pickup location name".
3. Set `SHIPROCKET_WEBHOOK_TOKEN` to a long random string. In Shiprocket → Settings → API → Webhooks, set URL `https://<domain>/api/webhooks/courier-tracking` and the same token.
4. Schedule `POST /api/cron/shipments` every 1–2 hours with `Authorization: Bearer <CRON_SECRET>`. This is the safety net for missed webhooks.
5. Admin → Integrations: confirm Shiprocket shows "connected".
6. Place **one real COD test order** to your own address. On the order page click **Book with Shiprocket** and check that the AWB, label and pickup date appear. Then **Cancel booking** (before pickup) and confirm it is cancelled in the Shiprocket panel.
7. If any step fails, the exact Shiprocket error is shown on the parcel. Send it to me and I'll adjust the field mapping.
8. Only then set `SHIPROCKET_LIVE_SERVICEABILITY=true`. Until then, checkout uses the manual PIN table.

## Safety properties (enforced in code)
- Booking resumes step by step. Every Shiprocket id is saved the moment it arrives. After a timeout, the code looks up the order in Shiprocket by its deterministic `channel_order_id` before retrying, so a timeout never creates a duplicate shipment.
- A 60-second database lease stops two admins booking the same parcel at once.
- Booking never marks a parcel shipped. Only courier tracking (webhook/sync) moves status.
- A token lease guards every booking write. Cancel is conditional on the parcel not being scanned yet. The COD amount per parcel is fixed at first booking, checked against the order grand total, and booking refuses if any item is unassigned.
- Older or duplicate courier events are kept as history but never change status. First-mile scan locations are never stored, so supplier cities can't reach customers.
- Status never regresses. RTO is one-way. Unknown courier statuses are recorded and the owner is alerted instead of guessing.
- The webhook is authenticated with a constant-time token check, deduplicated (`WebhookEvent` and `ShipmentEvent.providerEventKey`), and returns 500 on processing errors so Shiprocket retries safely.
- Demo orders and unpaid prepaid orders cannot be booked. Manual dispatch is blocked once a Shiprocket booking exists.
- Customer tracking hides admin notes and provider bookkeeping. Supplier and pickup details are never exposed.

## Credentials still required
Shiprocket API user plus registered pickup locations and webhook token · Resend key + verified domain · WhatsApp token + approved templates · Cloudinary · `CRON_SECRET` · Razorpay test then live keys + webhook secret · production `APP_URL`, `AUTH_SECRET`, `DATABASE_URL`.
