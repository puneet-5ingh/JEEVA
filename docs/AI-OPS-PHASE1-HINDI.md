# JEEVA AI Corporate OS — Phase 1 (neev)

Branch: `ai-ops/phase-1`. Production par kuch nahi badla. Koi Claude API call nahi.

## Kya bana
- **Database:** 19 naye `Ai*` tables (migration `20261224150000_ai_ops_phase1`). Purane tables ko chhua nahi.
- **Agent registry:** `src/lib/ai-ops/registry/` — JEEVA BOSS, 16 directors, 123 specialists. Har agent ke tools, level (L1/L2/L3), model aur budget code mein. Badlav sirf PR se.
- **Permission engine:** `src/lib/ai-ops/levels.ts` — L1 khud, L2 sirf approved policy mein, L3 owner approval + 2FA, aur refund/payout/transfer/bank/delete/secrets kabhi nahi.
- **Task board:** state machine (Done sirf evidence + verification ke baad), dedupe, retry (1/5/15 min), lease.
- **Audit chain:** `AiAuditEvent` — har event pichle ke hash se juda; chhed-chhaad turant pakdi jaati hai.
- **Command Center:** `/admin/ai` (Overview), `/admin/ai/tasks`, `/admin/ai/approvals` (har faisle par 2FA code), `/admin/ai/agents`. Sirf owner.
- **DB roles (Phase 2 ke liye):** `prisma/ai_ops_roles.sql` — read-only masked views (`ai_ro`), worker role jo apna approval khud approve nahi kar sakta.

## Localhost par chalane ke steps (project folder mein, PowerShell)
```
npx prisma migrate deploy
npx prisma generate
```
Phir dev server band karke dobara chalao (`npm run dev`). Uske baad:
```
npm run ai:sync
npm run ai:import-memory
npm test
```
`/admin/ai` kholo. "Approval Center" mein "Test request banao" se 2FA wala flow aazma sakte ho (ye action kuch nahi karta).

## Production (jab aap chaho — abhi zaroori nahi)
Merge aur deploy aap khud karoge. Server par migration apne aap nahi chalti; deploy guide ke hisaab se `migrate deploy` aap chalaoge. `db:ai-roles` Phase 2 se pehle chalana hai.

## Phase 1 mein kya NAHI hai
Koi agent khud kaam nahi karta, koi Claude API kharcha nahi, koi message ya action bahar nahi jaata. Wo Phase 2 (aapki alag approval ke baad).
