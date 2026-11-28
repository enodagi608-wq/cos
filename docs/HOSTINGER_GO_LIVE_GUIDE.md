# COS — Hostinger Go-Live Guide

**Status:** codebase build-verified and deployment artifacts prepared.  
**Target:** Hostinger Node.js hosting (web on port 3000, admin 3001, marketing 3002) + Supabase Cloud + Cloudflare (DNS/WAF/SSL).  
**Last verified:** builds, typecheck, lint and unit tests pass locally on Node 24 / npm 11.

> The project historically targeted Cloudflare Workers. This guide is the authoritative Hostinger Node.js deployment path. `wrangler.toml` and `build:cloudflare` remain available as an alternative but are not used here.

---

## 1. What was fixed for Hostinger

- All three apps emit Next.js `standalone` output (`apps/web`, `apps/admin`, `apps/marketing`).
- Removed the broken `experimental.optimizeCss` setting (it required the missing `critters` package and failed production prerendering).
- Added `apps/admin/next.config.ts` (previously missing).
- Added `scripts/prepare-hostinger.mjs` and `npm run deploy:prepare` to copy `.next/static` + `public` into each standalone bundle and generate a PM2 `ecosystem.config.js`.
- Updated `.env.example` to match the environment variables actually read by the code.
- Fixed the admin Plans page endpoint and its API route.

## 2. Prerequisites

- Hostinger Node.js 20+ plan with SSH access (Node 22/24 LTS recommended).
- Supabase project (Postgres, Auth, Storage, Realtime).
- Domain `cos.nilelink.app` in Cloudflare (orange cloud, Full (Strict) SSL, Always Use HTTPS).
- Resend account with a verified sending domain.
- Payment provider accounts only for providers you will enable.

## 3. Supabase setup (do this first)

1. In Supabase → Settings → Auth → URL Configuration:
   - Site URL: `https://cos.nilelink.app`
   - Redirect URLs: add
     - `https://cos.nilelink.app/auth/callback`
     - `https://cos.nilelink.app/**`
     - `https://admin.cos.nilelink.app/**`
2. Enable email confirmation (Settings → Auth → Providers → Email → Confirm email = on).
3. Set the SMTP/Resend integration or use Supabase SMTP with your verified domain so verification and reset emails actually deliver.
4. Apply migrations to a **disposable/staging** project first:
   ```bash
   npm ci
   npx supabase link --project-ref <staging-project-ref>
   supabase db push
   ```
   Verify 44 migrations (`00001`–`00044`) apply from zero and that `plans` / `plan_prices` tables and seeded plan rows exist.
5. Only after staging verification, point the CLI at the production ref and run `supabase db push`. Take a database backup immediately before.

## 4. Environment file

On the Hostinger server, create `/home/<user>/cos/.env.production` from `.env.example` with real production values.

Important:
- `NEXT_PUBLIC_*` values are compiled into the browser bundle. Set them **before** `npm run build`.
- `SUPABASE_SERVICE_ROLE_KEY` is a secret. Never expose it in `NEXT_PUBLIC_*`.
- Set `NEXT_PUBLIC_APP_URL=https://cos.nilelink.app` (no trailing slash).
- Restrict the file: `chmod 600 .env.production`.

## 5. Build and prepare

Run on the Hostinger server (so the standalone bundle contains Linux binaries such as `sharp`):

```bash
cd /home/<user>/cos
git clone https://github.com/enodagi608-wq/cos.git .   # first deploy only
npm ci
# create .env.production (see section 4)
npm run deploy:check
```

`deploy:check` runs typecheck → lint → tests → production build → `deploy:prepare`.

Expected standalone servers:
```bash
ls apps/web/.next/standalone/apps/web/server.js
ls apps/admin/.next/standalone/apps/admin/server.js
ls apps/marketing/.next/standalone/apps/marketing/server.js
```

## 6. Start with PM2

```bash
npm install -g pm2
pm2 start ecosystem.config.js
pm2 save
pm2 startup   # follow the printed command to enable boot restart
```

Ports:

| App | Port | Suggested hostname |
| --- | --- | --- |
| web | 3000 | cos.nilelink.app |
| admin | 3001 | admin.cos.nilelink.app |
| marketing | 3002 | www.cos.nilelink.app or marketing.cos.nilelink.app |

Point Cloudflare DNS (or the Hostinger reverse proxy) at the correct port for each hostname. Terminate TLS at Cloudflare/Hostinger and proxy to `127.0.0.1:<port>`.

## 7. Webhooks

Configure these URLs with the matching secrets from `.env.production`:

- Stripe / MyFatoorah / PayMob / Tap: `https://cos.nilelink.app/api/webhooks/payments?provider=<provider>`
- WhatsApp: `https://cos.nilelink.app/api/communication/webhooks/whatsapp`
  - Verify token = `META_WHATSAPP_WEBHOOK_VERIFY_TOKEN`
  - App secret = `META_WHATSAPP_WEBHOOK_SECRET`

## 8. Post-deploy verification

```bash
pm2 status
pm2 logs --lines 100
curl -I https://cos.nilelink.app/
curl -I https://cos.nilelink.app/login
curl -I https://admin.cos.nilelink.app/login
```

Then manually verify:
1. Register a new account → verification email arrives → confirm link → `/select-plan`.
2. Select a plan → onboarding → clinic dashboard.
3. Create patient, doctor, service, appointment; reception and doctor views show the same data.
4. Patient booking flow and reschedule/cancel.
5. Admin panel: create/edit a plan; check clinics, subscriptions, support.
6. Switch language EN ↔ AR; check RTL on Arabic.
7. Resize to mobile/tablet/desktop; no horizontal overflow.

## 9. Rollback

```bash
pm2 stop all
git checkout <previous-green-commit>
npm ci
npm run deploy:check
pm2 restart all
```

Database rollback is a separate Supabase backup restore; never roll back migrations blindly.

## 10. Known external gates

The repository cannot prove the following without real credentials; they must be checked by the operator before go-live:
- production Supabase migration history and RLS behaviour,
- email deliverability (SPF/DKIM/DMARC for the Resend domain),
- payment provider live keys and webhook signatures,
- Hostinger port forwarding/reverse proxy configuration.
