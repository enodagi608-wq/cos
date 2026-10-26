# COS — Deployment Guide

> **Historical guide, superseded 2026-10-05.** Do not use its Hostinger deployment or 20-migration commands. Follow [CLOUDFLARE_DEPLOYMENT_GUIDE.md](CLOUDFLARE_DEPLOYMENT_GUIDE.md); the current release gate is [engineering/production-remediation-status.md](engineering/production-remediation-status.md) and remains **BLOCKED**.

> **Audience**: Developer who has never seen this repository
> **Phase**: Production Deployment

---

## Step 1: Prerequisites

### Required Accounts
- [ ] Hostinger account (Node.js hosting)
- [ ] Supabase Cloud project
- [ ] Cloudflare account (DNS/SSL/WAF)
- [ ] Domain `cos.nilelink.app` registered

### Required Tools
- Node.js ≥ 20.0.0: https://nodejs.org/
- npm ≥ 10.0.0 (comes with Node.js)
- Git
- Code editor (VS Code recommended)

---

## Step 2: Clone Repository

```bash
git clone <repository-url>
cd cos
```

---

## Step 3: Install Dependencies

```bash
npm install
```

This installs all packages across the monorepo using npm workspaces.

---

## Step 4: Configure Supabase

### Create Supabase Project
1. Go to https://supabase.com/dashboard
2. Click "New Project"
3. Name: `cos`
4. Plan: Pro (required for RLS, Storage, Edge Functions)
5. Note the **Project URL** and **Anon Key** from Settings → API

### Get Service Role Key
1. Go to Settings → API → Project URL
2. The service role key is shown (click "Reveal")
3. **NEVER expose this key in client code**

### Apply Migrations
```bash
cd supabase
supabase db push
```

This applies all 20 migrations in order.

### Enable Auth
1. Go to Authentication → Settings
2. Enable email/password authentication
3. Set site URL: `https://cos.nilelink.app`
4. Add redirect URLs:
   - `https://cos.nilelink.app/auth/callback`
   - `https://cos.nilelink.app`

### Configure Storage
1. Go to Storage → Buckets
2. Create buckets: `avatars`, `medical-files`, `attachments`, `reports`
3. Set all buckets to **private** (no public access)
4. Enable RLS on all buckets

### Configure Edge Functions (if needed)
```bash
cd supabase/functions
supabase functions deploy send-notification
supabase functions deploy process-job
```

---

## Step 5: Configure Environment Variables

### Copy `.env.example`
```bash
cp .env.example .env.local
```

### Edit `.env.local`
Fill in ALL values:

```env
# Supabase (SERVER ONLY — never expose in client code)
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key-here
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here

# App
NEXT_PUBLIC_APP_URL=https://cos.nilelink.app
NEXT_PUBLIC_SITE_NAME=COS
NEXT_PUBLIC_SITE_URL=https://cos.nilelink.app
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here

# Auth
NEXT_PUBLIC_AUTH_REDIRECT_URL=https://cos.nilelink.app/auth/callback

# WhatsApp
WHATSAPP_PROVIDER=meta
META_WHATSAPP_WEBHOOK_SECRET=your-hmac-secret-here
META_WHATSAPP_WEBHOOK_VERIFY_TOKEN=your-verify-token-here
WHATSAPP_API_KEY=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_BUSINESS_ACCOUNT_ID=

# Email
RESEND_API_KEY=re_xxxxxxxxxxxx

# Stripe (if using payments)
STRIPE_SECRET_KEY=sk_live_xxxx
STRIPE_WEBHOOK_SECRET=whsec_live_xxxx
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_xxxx

# Cloudflare
CLOUDFLARE_API_TOKEN=your-cloudflare-token
CLOUDFLARE_ZONE_ID=your-zone-id

# Features
NEXT_PUBLIC_ENABLE_DEMO_MODE=false
NEXT_PUBLIC_ENABLE_CHAT=true
```

### ⚠️ CRITICAL SECURITY NOTES
- `SUPABASE_SERVICE_ROLE_KEY` is SERVER-ONLY
- `META_WHATSAPP_WEBHOOK_SECRET` is SERVER-ONLY
- NEVER include these in `NEXT_PUBLIC_*` variables
- NEVER commit `.env.local` to git

---

## Step 6: Build Application

```bash
npm run build
```

This builds all packages and apps. The Next.js app produces standalone output.

### Expected Output
- `apps/web/.next/standalone/` — Standalone server
- `apps/web/.next/static/` — Static assets
- `apps/web/.next/server/` — Server components

---

## Step 7: Deploy to Hostinger

### Option A: Direct Upload
1. Copy `apps/web/.next/standalone/` contents to Hostinger
2. Copy `apps/web/.next/static/` to Hostinger public directory
3. Set document root to the standalone server directory

### Option B: PM2 Process Manager
```bash
cd apps/web
npm install pm2 -g
pm2 start server.js --name cos-web
pm2 save
pm2 startup
```

### Option C: Hostinger hPanel
1. Go to Hostinger hPanel → Websites
2. Upload files to `public_html`
3. Set Node.js version to 20
4. Set startup file to `server.js`

---

## Step 8: Configure DNS and SSL

### Cloudflare Setup
1. Log into Cloudflare
2. Select your domain `cos.nilelink.app`
3. Add DNS records:
   ```
   Type: A
   Name: cos.nilelink.app
   Value: [Hostinger server IP]
   Proxy status: Proxied (orange cloud)
   ```
4. Enable SSL/TLS → Full/Strict
5. Enable WAF (Web Application Firewall)
6. Enable rate limiting rules:
   - `/api/public/auth/*`: 100 requests/hour per IP
   - `/api/public/booking/*`: 50 requests/hour per IP
   - `/api/webhooks/*`: 1000 requests/hour per IP

### SSL Certificate
- Cloudflare handles SSL automatically when proxied
- No manual certificate needed
- HSTS is set by Next.js `next.config.ts`

---

## Step 9: Configure Webhooks

### WhatsApp Webhook
1. Go to Meta Developer Dashboard
2. Configure webhook URL: `https://cos.nilelink.app/api/communication/webhooks/whatsapp`
3. Set verify token: (same as `META_WHATSAPP_WEBHOOK_VERIFY_TOKEN`)
4. Set callback URL to the above URL
5. Subscribe to `messages` and `message_deliveries` fields

### Payment Webhooks
1. Go to Stripe Dashboard → Developers → Webhooks
2. Add endpoint: `https://cos.nilelink.app/api/webhooks/payments?provider=stripe`
3. Select events: `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`

### Supabase Webhooks
1. Go to Supabase Dashboard → Database → Webhooks
2. Configure triggers for `appointments`, `patients`, `notifications`

---

## Step 10: Verify Production

### Test Endpoints
```bash
# Homepage
curl https://cos.nilelink.app

# Auth
curl https://cos.nilelink.app/api/public/auth

# Public booking
curl -X POST https://cos.nilelink.app/api/public/bookings \
  -H "Content-Type: application/json" \
  -H "Origin: https://cos.nilelink.app" \
  -d '{"..."}'

# Health check
curl https://cos.nilelink.app/api/health
```

### Verify Security Headers
```bash
curl -I https://cos.nilelink.app
# Should show:
# X-Frame-Options: DENY
# X-Content-Type-Options: nosniff
# Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
# Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
```

### Verify Admin Access
1. Log in as admin
2. Navigate to `/admin`
3. Verify middleware redirects non-staff users

---

## Step 11: Seed Development Data (Optional)

```bash
cd supabase
supabase db seed
```

This creates demo clinic, owner user, and working hours.

---

## Step 12: Monitoring and Maintenance

### Check Logs
```bash
# Hostinger
pm2 logs cos-web

# Supabase
supabase logs
```

### Update Deployment
1. Pull latest code
2. `npm install`
3. `npm run build`
4. Restart server
5. `npm run db:migrate` if new migrations exist

### Database Backups
- Enable Supabase automatic daily backups
- Export before major migrations: `supabase db dump`

---

## Troubleshooting

### Application Won't Start
1. Check `.env.local` has all required variables
2. Verify `SUPABASE_SERVICE_ROLE_KEY` is set
3. Check Node.js version: `node -v` (must be ≥ 20)
4. Check port availability (default 3000)

### Database Connection Fails
1. Verify `SUPABASE_URL` and `SUPABASE_ANON_KEY` are correct
2. Check Supabase project is active
3. Verify IP whitelist (if configured)

### Auth Not Working
1. Verify `NEXT_PUBLIC_AUTH_REDIRECT_URL` matches Supabase settings
2. Check Supabase Auth configuration
3. Verify `NEXT_PUBLIC_SUPABASE_ANON_KEY` is correct

### Webhook Returns 401
1. Verify `META_WHATSAPP_WEBHOOK_SECRET` is correct
2. Check signature format: `sha256=<hex>`
3. Verify the signature is computed from raw body

---

## Environment Variables Reference

| Variable | Required | Type | Description |
|----------|----------|------|-------------|
| `SUPABASE_URL` | Yes | String | Supabase project URL |
| `SUPABASE_ANON_KEY` | Yes | String | Supabase anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | String | Server-only service role key |
| `NEXT_PUBLIC_APP_URL` | Yes | String | Application URL |
| `NEXT_PUBLIC_SITE_URL` | Yes | String | Used for CSRF validation |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | String | Client-side Supabase URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | String | Client-side Supabase key |
| `NEXT_PUBLIC_AUTH_REDIRECT_URL` | Yes | String | Auth callback URL |
| `META_WHATSAPP_WEBHOOK_SECRET` | Yes | String | WhatsApp webhook HMAC secret |
| `META_WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Yes | String | WhatsApp webhook verification |
| `RESEND_API_KEY` | Yes | String | Email provider API key |
| `STRIPE_SECRET_KEY` | No | String | Payment provider |
| `STRIPE_WEBHOOK_SECRET` | No | String | Payment webhook secret |
| `CLOUDFLARE_API_TOKEN` | No | String | Cloudflare API access |
| `CLOUDFLARE_ZONE_ID` | No | String | Cloudflare zone ID |
| `NEXT_PUBLIC_ENABLE_DEMO_MODE` | No | Boolean | Demo mode toggle |
| `NEXT_PUBLIC_ENABLE_CHAT` | No | Boolean | Chat feature toggle |

---

## Rollback Procedure

If the deployment fails:

1. **Application rollback**: Deploy previous build to Hostinger
2. **Database rollback**: No changes needed (migrations are additive)
3. **Cloudflare rollback**: Revert to previous configuration
4. **Emergency**: Set `NEXT_PUBLIC_ENABLE_DEMO_MODE=true` to disable booking

No database migrations need to be rolled back. The `00020_p0_rls_fixes.sql` migration only adds new policies and tables — it doesn't modify existing data.
