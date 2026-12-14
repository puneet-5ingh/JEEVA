# JEEVA — Security Regression Tests

## Existing automated tests (passing: 95/95, run 2026-12-14 in the sandbox via a node:test shim; confirm with `npm test`)
| Control | Test file | Covers |
|---|---|---|
| Owner TOTP | `tests/totp.test.ts` | RFC 6238 vectors, ±1 step, replay refusal, malformed codes, AES-GCM tamper detection, recovery-code uniqueness and hashing |
| Staff permissions | `tests/permissions.test.ts` | Owner has everything; staff only listed perms; customers none; no finance/supplier perms in catalogue; unknown perms rejected |
| CSRF / secrets | `tests/security-gates.test.ts` | Same-origin check (same/evil/missing Origin), constant-time secret compare, Razorpay launch gate |
| XSS in JSON-LD | `tests/seo.test.ts` | `</script>` breakout escaped; APP_URL origin-only |
| Coupons | `tests/coupons.test.ts` | Server-side limits, dates, min order, caps |
| Courier status | `tests/tracking-status.test.ts` | No status regression, RTO one-way, unknown statuses not guessed |
| Money | `tests/shiprocket-payload.test.ts`, `tests/returns-cod.test.ts`, `tests/supplier-settlement.test.ts` | Paisa-exact splits, remittance must equal bank credit exactly, no double payout |

## Tests to add with each remediation batch
| Finding | Test |
|---|---|
| F-01 | 20 concurrent wrong OTP guesses produce ≤5 evaluated; after lock, the correct code is refused; an older OTP is refused once a newer one exists |
| F-02 | Seed exits non-zero for a non-localhost DB; `isDemo` login refused in production |
| F-03 | 11th request/min from one IP gives 429; buckets shared across instances (DB-backed) |
| F-04/05 | Expired lock + 1 wrong attempt does not re-lock; 20 parallel wrong logins produce ≤5 bcrypt runs |
| F-06 | Same status/body for existing vs unknown email (login, register, verify) |
| F-07 | No `Notification.body` contains the reset code |
| F-08 | `csvCell("=1+1") === "'=1+1"` for `= + - @ \t \r` prefixes |
| F-09/21 | Cross-origin POST to login/register/logout/checkout gives 403 |
| F-10 | Guest stock-alert POST gives 401; no cross-user overwrite |
| F-13 | Responses include CSP header |
| F-14 | HTML disguised as `.jpg` rejected |

## Manual test script (run on staging before launch)
1. **Customer A vs B:** sign in as A, copy an order URL and an address id. Sign in as B and open them: expect 404 or a redirect.
2. **Staff boundaries:** a staff role with only `orders:read` cannot open `/admin/finance`, cannot change status, sees no supplier names.
3. **Owner MFA:** a password-only session cannot open any `/admin` page; a reused code is refused; 5 wrong codes lock for 15 minutes and send an email alert.
4. **Webhook:** POST to `/api/webhooks/courier-tracking` without `x-api-key` gives 401; the same event twice is recorded once.
5. **Cron:** POST without a bearer gives 401.
6. **Tracking link:** tamper one character in the token gives 401.
