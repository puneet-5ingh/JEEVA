# JEEVA – Payment Gateway (Razorpay)

Updated 2026-12-17. YOUPI PG has been removed from the code, admin panel, env examples and tests. Razorpay is the only online gateway. Cash on Delivery is unchanged.

## Code map
| Area | File |
|---|---|
| Active gateway resolver (fail closed) | `src/lib/payments/gateway-service.ts` |
| Switch policy (Super Admin only, audited) | `src/lib/payments/gateway-policy.ts` |
| Checkout session creation | `src/lib/payments/online-checkout.ts` |
| Shared capture lifecycle | `src/lib/payments/confirm-payment.ts` |
| Razorpay order / verify | `src/app/api/checkout/razorpay/` |
| Payment status for the return page | `src/app/api/checkout/status/route.ts` |
| Admin gateway switch | `src/app/api/admin/payment-gateway/route.ts`, `src/components/admin/PaymentGatewaySelector.tsx` |

## Database
- `PaymentProvider` enum still lists `YOUPI`. It was kept on purpose, because Postgres cannot drop an enum value safely while rows reference it. Existing YOUPI payment rows (if any) stay untouched for accounting. No code creates or reads them.

## Enable Razorpay
1. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` and `RAZORPAY_ENABLED=true` on the server.
2. Admin → Settings → Payment gateway → Test connections.
3. Select Razorpay → Save changes → Confirm (Super Admin with 2FA).
4. Place a test order with `rzp_test_` keys first, then switch to `rzp_live_` keys.

## Tests
`tests/payment-gateways.test.ts` covers gateway selection, switching rules and audit, Razorpay readiness, the status-token, and a guard that fails if removed-provider code reappears under `src/`.
