# JEEVA customer storefront and account workflows

This feature branch upgrades the customer shopping journey and account self-service on top of the existing Next.js, Prisma and PostgreSQL store.

## Implemented in this branch

### Product discovery and product details
- Product image gallery with hover zoom, product videos, size/colour variant selection and SKU display.
- Stock visibility, category size guide, product specifications, related products, wishlist and product sharing.
- Verified-purchase review submission; public reviews are shown only after moderation.
- Category, brand, size, colour, price and stock filters with relevance, newest, price and best-selling sorting.
- Signed-in recently viewed products and search history.

### Cart and checkout
- Save-for-later cart items with server-side quantity and stock checks.
- Guest cart is merged into the signed-in customer's account cart on login, with quantity caps based on current inventory.
- Existing checkout continues to verify PIN-code serviceability, shipping option, COD eligibility and server-calculated order totals.
- Razorpay checkout verifies signature and independently fetches the captured payment server-side; webhook handling remains part of the existing payment foundation.

### Customer account
- Registration email OTP verification with hashed, expiring codes, attempt limits and resend throttling.
- Password reset by email OTP; a successful reset revokes active sessions.
- Login is blocked until email verification is complete.
- Profile management and up to 10 saved addresses with add/edit/delete/default controls.
- Account-linked orders, detailed order timeline, payment/refund view and delivery estimate.
- Customer cancellation is available before shipment. Inventory is restocked only when the order flow actually reserved it; a captured payment still requires owner-reviewed refund processing.
- Delivered orders accept return/exchange requests within the configured period, measured from confirmed shipment delivery. Requests remain owner-reviewed.
- Authenticated printable invoice view; customers can use browser Print → Save as PDF. This branch does not generate a binary PDF file on the server.
- Recently viewed and search history page.

### Support and notifications
- Customer support ticket creation, status/history and customer replies while tickets are open.
- Back-in-stock subscriptions per product variant.
- Back-in-stock email notifications and WhatsApp notifications only when the customer explicitly opts in.
- Email/WhatsApp delivery uses the existing authenticated notification cron worker and retry queue.

## Configuration and deployment
- Deploy the new `StockAlert` migration with `npm run db:deploy` before deploying the app code.
- Configure `RESEND_API_KEY`, `EMAIL_FROM` and `CRON_SECRET` to activate OTP and email alerts.
- Configure Meta WhatsApp Cloud API credentials to activate opted-in WhatsApp alerts.
- Set `CUSTOMER_RETURN_WINDOW_DAYS` (0–30; default 7) to match the published return policy.
- Run the notification cron every five minutes.

## Deliberate limitations / external operational work
- The invoice is a print-ready HTML invoice view, not a server-generated downloadable PDF. It can be saved as PDF through the browser's print dialog.
- Tax/GST breakdown is limited to values recorded on each order; do not treat missing GST details as zero-rated or tax advice. Configure GSTIN, HSN and tax policy before production invoices.
- Return/exchange requests are requests for owner review; this does not automatically issue refunds or ship replacements.
- Shiprocket automatic booking, AWB, courier selection and live tracking sync are not part of this customer-workflow batch.
- Supplier settlement/payout formula and automation remain separate pending business-policy confirmation.
- Production integrations require real credentials and staging tests.

## Safety
- Work is isolated to `feature/order-management-pro-2026-12-09` and PR #2.
- Existing PR #1 and the base branch were not changed.
- Local uncommitted files in the user's working directory were not accessed or overwritten.
