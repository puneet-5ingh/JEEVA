# JEEVA — Security Remediation Plan (prioritised)

**Nothing below has been implemented yet.** Each batch is a small, reviewable change with its own regression tests. Waiting for your approval per batch.

## Batch 1: fix before launch (High)
| # | Finding | Change | Migration? | Effort |
|---|---|---|---|---|
| 1 | F-01 OTP brute force | Atomic attempt reservation, invalidate older OTPs, constant-time compare (verify-email, password-reset) | No | S |
| 2 | F-02 Demo accounts | Seed refuses non-localhost DB; login rejects `isDemo` admins/customers in production; pre-launch SQL check in deploy guide | No | S |
| 3 | F-07 Reset OTP plaintext | Send reset email directly via provider; never store the code | No | S |

## Batch 2: abuse protection (Medium)
| # | Finding | Change | Migration? |
|---|---|---|---|
| 4 | F-03 / F-12 Rate limiting | `src/lib/rate-limit.ts` backed by PostgreSQL `RateLimitBucket` (works with several app instances, no Redis). Apply to: customer+admin login, register, verify-email, password-reset, two-factor, quote, place-order, stock-alerts, support, reviews | **Yes**: additive table |
| 5 | F-04 / F-05 Lockout | Reset counter when lock expires; atomic increment before bcrypt; lock per account+IP; owner alert | No |
| 6 | F-06 Enumeration | Dummy bcrypt; identical responses for login, register, verify-email | No |
| 7 | F-09 / F-21 CSRF | Origin check on login, register, logout, two-factor, checkout routes | No |
| 8 | F-10 Stock alerts | Require customer session; no cross-user overwrite | No |
| 9 | F-08 CSV injection | Shared `csvCell()` in all 5 exports | No |

## Batch 3: hardening (Low)
| # | Finding | Change |
|---|---|---|
| 10 | F-13 CSP | Add CSP in **report-only** first, then enforce |
| 11 | F-14 Upload | Magic-byte check, discard client filename |
| 12 | F-15 Category URLs | https-only on create; safe CSS quoting |
| 13 | F-16 Admin notes | Hide internal notes from customer/tracking views |
| 14 | F-17 Cart on logout | Clear cart cookie; merge only ownerless carts |
| 15 | F-18 Error leaks | Generic client messages |
| 16 | F-20 Webhook size | Content-length precheck |
| 17 | F-22 Key separation | HKDF purpose keys; tracking-token validity 60 days (existing links keep working until expiry) |
| 18 | F-23 / F-24 | Byte-length password limit; trust only proxy IP header |

## Batch 4: with upcoming modules
| # | Item | When |
|---|---|---|
| 19 | F-11 Staff 2FA | Next admin round (reuses owner TOTP) |
| 20 | F-25 Razorpay webhook | **Before** `RAZORPAY_ENABLED=true` |
| 21 | F-26 Customer change-password / sign-out-all | With MSG91 mobile OTP module |
| 22 | F-30 PostgreSQL RLS | Designed together with the vendor portal |
| 23 | F-28 Dependency audit | You run `npm audit --omit=dev` on your PC; I update in small batches |

## Out of scope for code (your side)
- Use a long random `SHIPROCKET_WEBHOOK_TOKEN` and `CRON_SECRET` (`openssl rand -base64 48`).
- HTTPS only (Caddy does this automatically); never expose port 3000 or PostgreSQL publicly (the compose file already binds to localhost).
- Daily encrypted DB backups and a restore drill.
- External penetration test before high-volume launch.
