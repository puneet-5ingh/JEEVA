# JEEVA — Security Hardening Report (audit phase)

**Date:** 2026-12-14 · **Scope:** full application source, config, migrations, git history (secrets) · **Changes made:** none (audit only, as requested).

## Summary
No Critical issues and no IDOR/BOLA were found. Every customer resource is scoped to the signed-in user, and every admin route is gated by owner or staff permission. The most important gaps are **abuse resistance** (no IP rate limiting, OTP brute force via parallel requests, lockout abuse) and **one deployment hazard** (demo accounts can be seeded into a production database). All are fixable without database risk.

## Control matrix
| Area | Control | Status |
|---|---|---|
| Injection | Prisma parameterised queries; the 6 `$queryRaw` calls are tagged templates (safe) | IMPLEMENTED AND TESTED (review) |
| Injection | Zod validation on all mutating APIs; no mass assignment | IMPLEMENTED (review) |
| XSS | React escaping; single `dangerouslySetInnerHTML` (JSON-LD) escaped | IMPLEMENTED AND TESTED |
| XSS | Content-Security-Policy | MISSING (F-13) |
| XSS | Admin URL fields scheme-checked | PARTIALLY (F-15: category create) |
| CSRF | Origin check on admin + customer mutations; SameSite strict (admin) / lax (customer) | IMPLEMENTED AND TESTED |
| CSRF | Login / register / logout / checkout Origin check | MISSING (F-09, F-21) |
| Uploads | Owner-only, type + size limits, Cloudinary, no local writes | PARTIALLY (F-14: no magic bytes) |
| SSRF | All server fetches to hard-coded provider hosts; no user-controlled URLs fetched | IMPLEMENTED (review) |
| IDOR | Ownership on orders, addresses, wishlist, reviews, tickets, returns, invoices, cart | IMPLEMENTED (review) |
| Rate limiting | Per-account lockout, per-email OTP throttle | PARTIALLY (F-03/04/05) |
| Passwords | bcrypt cost 12, no plaintext | IMPLEMENTED (F-23 minor) |
| Owner MFA | TOTP mandatory, encrypted secret, keyed recovery hashes, replay + attempt limits | IMPLEMENTED AND TESTED |
| Staff MFA | — | MISSING (F-11) |
| RBAC | Server-side on every route and page; staff never see supplier/finance data | IMPLEMENTED AND TESTED |
| Sessions | 256-bit tokens hashed at rest; rotation on login and 2FA; revoked on reset/password change | IMPLEMENTED (review) |
| Tokens in browser | No JWT; no tokens in localStorage | IMPLEMENTED |
| Secrets | `.env` git-ignored and never committed (history scanned); no hard-coded keys | IMPLEMENTED (verified) |
| Secrets | Demo credentials cannot reach production | PARTIALLY (F-02) |
| Payments | Razorpay signature + server re-fetch + amount binding | IMPLEMENTED (review); webhook MISSING (F-25), Razorpay OFF |
| Webhooks | Shiprocket constant-time token, idempotent, no regression | IMPLEMENTED AND TESTED |
| Cron | POST-only, constant-time bearer, fail-closed | IMPLEMENTED (review) |
| Headers | HSTS, XFO DENY, nosniff, Referrer, Permissions | IMPLEMENTED; CSP MISSING |
| Source maps | Production browser source maps off (default) | IMPLEMENTED |
| CORS | No `Access-Control-Allow-*` anywhere, so same-origin only | IMPLEMENTED |
| Logging | No OTP/password/token logging; full error objects logged | PARTIALLY (F-18) |
| Exports | CSV formula injection | MISSING (F-08) |
| Dependencies | `npm audit` | BLOCKED in sandbox (F-28): run locally |
| Vendor isolation / RLS | No vendor login exists yet | N/A (F-30: design with vendor portal) |

## Verdict
**Not yet production-hardened** for a public launch. After **Batch 1 + Batch 2** of the remediation plan (≈2 rounds), JEEVA is reasonable for a COD soft launch. Batch 3 can follow within the first weeks; Batch 4 ships with the upcoming modules.

See: `SECURITY-FINDINGS.md` (details), `SECURITY-REMEDIATION-PLAN.md`, `SECURITY-REGRESSION-TESTS.md`, `SECURITY-PRODUCTION-READINESS.md`.
