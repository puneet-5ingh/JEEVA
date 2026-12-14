# JEEVA — Credentials & Configuration Checklist

**Never paste passwords, API keys, tokens or recovery codes into chat.** Put them in the server's `.env` file (local) or your hosting provider's secret manager (production). Variable names only are listed here.

| Area | Environment variables | Where to get it | Status |
|---|---|---|---|
| Core | `DATABASE_URL`, `APP_URL`, `AUTH_SECRET` (32+ random chars; **do not change after 2FA setup**) | Your server / hosting | Required |
| Owner 2FA | none (uses `AUTH_SECRET`) | Your phone's authenticator app | Built; enrol at first sign-in |
| Shiprocket | `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD` (API user), `SHIPROCKET_WEBHOOK_TOKEN`, `SHIPROCKET_LIVE_SERVICEABILITY`, `SHIPROCKET_DEFAULT_DIMENSIONS_CM` | Shiprocket → Settings → API | Built, BLOCKED until configured |
| Razorpay | `RAZORPAY_ENABLED=false`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Razorpay Dashboard → API keys / Webhooks (test mode first) | OFF until you approve |
| Email | `RESEND_API_KEY`, `EMAIL_FROM` (verified domain), `OWNER_EMAIL` | resend.com | Built, not verified |
| SMS OTP (MSG91) | `MSG91_AUTH_KEY`, `MSG91_SENDER_ID`, `MSG91_OTP_TEMPLATE_ID`, `MSG91_DLT_TE_ID` | msg91.com + DLT portal (Jio/Vodafone/Airtel) | Next module; BLOCKED until DLT approval |
| WhatsApp | `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_API_VERSION`, `OWNER_WHATSAPP` | Meta Business → WhatsApp Cloud API (approved templates needed) | Built (free text only), not verified |
| Media | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | cloudinary.com | Built, not verified |
| Cron | `CRON_SECRET` | Generate a long random string | Schedule: `/api/cron/notifications` (5 min), `/api/cron/shipments` (1–2 h), `/api/cron/supplier-ledger` (daily) |
| SEO | `ALLOW_INDEXING=false` (set `true` only on the live domain) | — | Built |
| Testing | `SHOWCASE_TEST_MODELS=false` | — | Built |

## Business decisions still needed from you
1. DLT registration for SMS (company PAN/GST, sender ID, OTP template text).
2. Razorpay: test-mode run first, then explicit approval to enable live.
3. Shiprocket: register each supplier pickup location; one test booking + cancel.
4. Vendor marketplace: commission defaults for self-registered vendors, required KYC documents.
