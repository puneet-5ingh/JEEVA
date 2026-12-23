# JEEVA — Deploy Guide (Hindi / Hinglish)

Yeh guide aapko **localhost se live website** tak le jaati hai. Har step order mein kariye.

---

## Hissa A — Apne PC par pehle sab theek chalaiye

### A1. Database update (login error "Unable to sign in" yahi theek karta hai)
1. Chal raha server band kariye: terminal mein `Ctrl + C`.
2. Project folder mein **`update-database.bat`** par double-click kariye.
   - Yeh naye database badlaav lagata hai. **Koi data delete nahi hota.**
   - Agar "Generate failed" aaye: Task Manager mein saare **Node.js** process band kariye, dobara chalaiye.
3. Phir `start-jeeva.bat` chalaiye. Browser mein `http://localhost:3000` khulega.

Database purana hone par admin page ab crash nahi hota; wahan saaf likha aata hai **"Database update required"** aur theek karne ke steps.

### A2. Owner login + 2FA
1. `http://localhost:3000/admin/login` par email aur password daaliye.
2. Phone ke **Google Authenticator / Microsoft Authenticator** ko link kariye.
3. **10 recovery codes** sambhaal kar rakhiye (print ya password manager mein).

### A3. Launch se pehle zaroori settings (Admin → Delivery & policies)
- **PIN codes:** jin areas mein deliver karte hain unke PIN code paste kariye. **Iske bina checkout kaam nahi karega.**
- **Shipping method:** kam se kam ek (naam, price, free-above amount, delivery days).
- **Policies:** Privacy, Terms, Shipping, Return & Refund. Default text ek shuruaati template hai; apne CA/lawyer se check karwa kar "Publish" kariye.

### A4. Asli products + ek poora test order
1. Admin → Products: asli products, photos, price, stock.
2. Admin → Suppliers: har supplier ki settlement policy aur cost.
3. Storefront par khud ek **COD test order** kariye → admin mein Confirm → Processing → Packing → dispatch → delivered tak le jaiye.

### A5. Production build check (apne PC par)
```
npm run typecheck
npm run lint
npm test
npm run build
```
Koi error aaye to uska poora text mujhe bhejiye.

---

## Hissa B — Live server (VPS) par deploy

**Kya chahiye:** ek Linux VPS (2 GB RAM se upar; Hostinger, DigitalOcean, AWS Lightsail, etc.), aapka domain (jaise `jeeva.in`), aur domain ka DNS server ke IP par.

### B1. Server taiyaar
```sh
# Ubuntu par Docker install (official script)
curl -fsSL https://get.docker.com | sh
```

### B2. Code server par
GitHub se apni **approved branch** clone kariye (pehle code commit + push karna hoga; Hissa C dekhiye).

### B3. Production secrets (sirf server par, chat mein kabhi nahi)
```sh
cp .env.production.example .env.production
nano .env.production
```
Zaroori values:
| Variable | Kya daalein |
|---|---|
| `APP_URL` | `https://aapka-domain.in` |
| `AUTH_SECRET` | `openssl rand -base64 48` ka output (**2FA ke baad kabhi mat badliye**) |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | strong naya password |
| `DATABASE_URL` | `postgresql://USER:PASSWORD@db:5432/DB?schema=public` |
| `CRON_SECRET` | `openssl rand -base64 32` |
| `RESEND_API_KEY`, `EMAIL_FROM`, `OWNER_EMAIL` | customer OTP email ke liye **zaroori** |
| `RAZORPAY_ENABLED` | `false` (approval tak) |
| `ALLOW_INDEXING` | launch ke din `true` |

Baaki optional values: `JEEVA-CREDENTIALS-CHECKLIST.md`.

### B4. Start
```sh
docker compose --env-file .env.production -f docker-compose.production.yml build
docker compose --env-file .env.production -f docker-compose.production.yml up -d
curl -fsS http://127.0.0.1:3000/api/health
```
`{"ok":true,"db":"up","migrations":"current"}` aana chahiye. Migrations apne-aap lagte hain.

Ek baar database constraints lagaiye:
```sh
docker compose --env-file .env.production -f docker-compose.production.yml run --rm migrate npm run db:constraints
```

### B5. HTTPS (Caddy: sabse aasaan, free SSL apne-aap)
```sh
sudo apt install -y caddy
echo 'aapka-domain.in {
  reverse_proxy 127.0.0.1:3000
}' | sudo tee /etc/caddy/Caddyfile
sudo systemctl restart caddy
```

### B6. Scheduled jobs (cron)
Server ki ghadi UTC mein chalti hai (IST se 5½ ghante peeche). Roz wale bhaari kaam raat 3–4 baje IST (sabse kam traffic) par rakhe gaye hain: `30 21` = 03:00 IST, `0 22` = 03:30 IST, `30 22` = 04:00 IST.
```sh
crontab -e
```
Yeh paanch lines jodiye (`XXXX` = aapka CRON_SECRET). Admin → System health par "Scheduled jobs" batata hai ki har job time par chal raha hai ya nahi:
```
*/5 * * * * curl -fsS -X POST -H "Authorization: Bearer XXXX" https://aapka-domain.in/api/cron/notifications
*/5 * * * * curl -fsS -X POST -H "Authorization: Bearer XXXX" https://aapka-domain.in/api/cron/inventory-reservations
*/15 * * * * curl -fsS -X POST -H "Authorization: Bearer XXXX" https://aapka-domain.in/api/cron/sla
0 */2 * * * curl -fsS -X POST -H "Authorization: Bearer XXXX" https://aapka-domain.in/api/cron/shipments
30 22 * * * curl -fsS -X POST -H "Authorization: Bearer XXXX" https://aapka-domain.in/api/cron/supplier-ledger
```

### B7. Database backup (rozana)
Roz raat 03:00 IST par (sabse kam traffic ka samay) database ka backup `/var/backups/jeeva` mein banta hai (14 din tak rakha jaata hai). Khaali backup bane to script fail hoti hai aur log mein "BACKUP FAILED" likhti hai.
```
30 21 * * * cd /opt/jeeva/app && sh deploy/backup-db.sh >> /var/log/jeeva-db-backup.log 2>&1
```
Check: `tail -3 /var/log/jeeva-db-backup.log` aur `ls -lh /var/backups/jeeva | tail -3` (size 0 nahi hona chahiye).
Ek baar backup restore karke test zaroor kariye.

### B7b. Photos (apne server par)
Cloudinary ki keys na hon to product, seller, banner aur review photos isi server par `jeeva-media` volume mein save hoti hain (deploy ya restart par nahi mitti). Har photo 2000px tak chhoti hokar WebP banti hai, saath mein 600px ki card copy. Baad mein Cloudinary ki keys daalne par nayi photos Cloudinary par jaayengi; purani chalti rahengi.

Photos ka roz backup (raat 03:30 IST par, 14 din tak rakhta hai):
```sh
crontab -e
0 22 * * * cd /opt/jeeva/app && sh deploy/backup-media.sh >> /var/log/jeeva-media-backup.log 2>&1
```
Agar Admin → System health par "Photo uploads" ya "Seller document storage" laal ho (folder likhne layak nahi), ek baar chalaiye:
```sh
docker compose --env-file .env.production -f docker-compose.production.yml exec -u 0 web chown -R 1001:1001 /var/lib/jeeva
```

### B8. Live par pehla login
`https://aapka-domain.in/admin/login` → password → 2FA setup → recovery codes save → PIN codes, shipping, policies, products.

---

## Hissa C — Code ko Git mein save karna (deploy se pehle)
Is project ka naya kaam abhi commit nahi hua hai. Apne PC par:
```
cd C:\dev\jeeva-release-preview
git checkout -b release/jeeva-launch
git add -A
git status          (dekhiye: .env list mein NAHI hona chahiye)
git commit -m "JEEVA launch: fulfilment, finance, staff, coupons, SEO, 2FA, store settings"
git push -u origin release/jeeva-launch
```
Phir server par yahi branch clone kariye.

---

## Launch ke din kya chalega / kya nahi

| Feature | Status |
|---|---|
| Storefront, cart, COD checkout, coupons | ✅ chalega |
| Customer email signup / login / password reset | ✅ (Resend key chahiye) |
| Admin + 2FA, staff permissions | ✅ |
| Order management, manual dispatch, returns | ✅ |
| COD remittance, supplier settlements | ✅ |
| Shiprocket auto booking/tracking | ⏳ credentials + 1 test booking ke baad |
| Online payment (Razorpay) | ⏳ band; test mode + aapki approval ke baad |
| SMS OTP (MSG91) | ⏳ DLT approval + agla module |
| Vendor self-service portal | ⏳ agla module |
| WhatsApp messages | ⏳ approved templates ke baad |

**Salaah:** pehle **COD + manual shipping** ke saath soft launch kariye, kuch dino ke orders dekhiye, phir Shiprocket aur Razorpay ek-ek karke chalu kariye.
