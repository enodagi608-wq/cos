# COS — Deployment Architecture Decision

> **Historical decision, superseded 2026-10-05.** Cloudflare Workers via OpenNext is authoritative; this document's Hostinger recommendation and 20-migration inventory are obsolete. Current release status is **BLOCKED** in [production-remediation-status.md](engineering/production-remediation-status.md).

> **Date**: 2026-09-10
> **Phase**: Final Production Release Sprint

---

## Hostinger vs Cloudflare Assessment

### Hostinger Node.js Hosting ✅ SELECTED

| Criterion | Assessment |
|-----------|------------|
| Next.js SSR | ✅ Fully supported (Node.js runtime) |
| API routes | ✅ Fully supported |
| Middleware | ✅ Fully supported |
| Cookies/Sessions | ✅ Fully supported |
| Supabase server client | ✅ Fully supported |
| Dynamic routes | ✅ Fully supported |
| Server components | ✅ Fully supported |
| Webhook endpoints | ✅ Fully supported |
| File uploads | ✅ Fully supported |
| Node.js runtime | ✅ Required and available |
| Edge Functions | ❌ Not applicable (Deno-based, not needed) |

**Verdict**: Hostinger Node.js is **fully compatible** with the COS architecture.

### Cloudflare Pages/Workers ❌ NOT SELECTED

| Criterion | Assessment |
|-----------|------------|
| Next.js SSR | ⚠️ Limited support (Cloudflare Pages has experimental support) |
| API routes | ⚠️ Not directly supported (requires Workers compatibility) |
| Middleware | ⚠️ Limited — Next.js middleware requires Node.js runtime |
| Cookies/Sessions | ⚠️ Limited in Pages runtime |
| Supabase server client | ⚠️ Works but requires Node.js runtime |
| Dynamic routes | ⚠️ Experimental in Cloudflare Pages |
| Server components | ⚠️ Experimental |
| Webhook endpoints | ⚠️ Requires Workers configuration |
| File uploads | ⚠️ Complex setup required |
| Node.js runtime | ❌ Cloudflare Pages does NOT support Node.js runtime |

**Verdict**: Cloudflare Pages is **NOT compatible** with the current COS architecture. The application uses Next.js 15 with SSR, API routes, middleware, cookies, and server-side Supabase access — all requiring a Node.js runtime.

Cloudflare CAN be used for DNS, SSL/WAF, CDN, and rate limiting in front of Hostinger, but NOT as the primary hosting platform.

---

## Selected Architecture

**Primary**: Hostinger Node.js hosting

**CDN/WAF**: Cloudflare (DNS, SSL, WAF, rate limiting, caching)

```
User → Cloudflare (DNS + SSL + WAF + Rate Limit) → Hostinger Node.js (Next.js) → Supabase
```

---

## Required Runtime

- **Node.js**: ≥ 20.0.0 (required by `package.json` engines field)
- **Package Manager**: npm 10.0.0
- **Build Tool**: Next.js built-in compiler
- **Runtime**: `output: 'standalone'` (Next.js standalone output)

---

## Build Command

```bash
npm run build
```

This builds all packages and apps via Turborepo. The `apps/web` app produces standalone output.

---

## Start Command

```bash
cd apps/web
node server.js
```

Or with the standalone output:

```bash
cd apps/web
node .next/standalone/server.js
```

The `output: 'standalone'` configuration in `next.config.ts` creates a self-contained server.

---

## Environment Variables Required

See `.env.example` for all required variables. Key categories:

1. **Supabase**: URL, anon key, service role key
2. **Auth**: redirect URLs
3. **WhatsApp**: webhook secret and verify token
4. **Email**: Resend API key
5. **Payments**: Stripe/MYFatoorah/PayMob keys
6. **Cloudflare**: API token, zone ID
7. **Features**: demo mode, chat enable flags

**Critical**: `SUPABASE_SERVICE_ROLE_KEY` is SERVER-ONLY. Never exposed to client bundles.

---

## DNS Configuration

| Record | Value |
|--------|-------|
| `cos.nilelink.app` → | Hostinger server IP |
| `www.cos.nilelink.app` → | `cos.nilelink.app` (redirect) |

---

## SSL Configuration

- **Primary**: Cloudflare SSL (Full/Strict mode)
- **Fallback**: Hostinger SSL certificate
- **HSTS**: Enabled via `next.config.ts` (max-age=63072000; includeSubDomains; preload)

---

## Supabase Requirements

- **Project**: Supabase Cloud project
- **Database**: PostgreSQL with migrations applied
- **Auth**: Enabled with email/password
- **Storage**: Buckets configured with RLS policies
- **Edge Functions**: Required functions deployed (send-notification, process-job)
- **Migrations**: All 20 migrations applied in order
- **RLS**: Enabled on all business tables
- **Secrets**: `SUPABASE_SERVICE_ROLE_KEY` stored in Supabase secrets

---

## Webhook URLs

| Webhook | URL |
|---------|-----|
| WhatsApp | `https://cos.nilelink.app/api/communication/webhooks/whatsapp` |
| Payment | `https://cos.nilelink.app/api/webhooks/payments?provider=stripe` |
| Supabase | Configured in Supabase dashboard |

---

## Background Job Requirements

- **Scheduling engine**: Client-side only (no server function needed)
- **Job processing**: `supabase/functions/process-job/index.ts` (if implemented)
- **Notifications**: `supabase/functions/send-notification/index.ts` (if implemented)
- **Cron**: Supabase Edge Functions or external cron service

---

## Rollback Procedure

### Application Rollback
1. Deploy previous stable release to Hostinger
2. No database changes needed (migrations are additive)
3. Keep `00020_p0_rls_fixes.sql` migration — it only adds new policies

### Database Rollback
1. Do NOT modify existing migrations
2. New migrations can be rolled back manually if needed
3. Backup database before any migration run

### Cloudflare Rollback
1. Revert Cloudflare configuration to previous state
2. DNS records remain unchanged

---

## Emergency Procedures

### Disable Booking
- Set `NEXT_PUBLIC_ENABLE_DEMO_MODE=true` to block public booking
- Or remove `booking_events` index and public booking routes temporarily

### Disable Communication
- Remove `WHATSAPP_PROVIDER` from environment
- Or set `NEXT_PUBLIC_ENABLE_CHAT=false`

### Database Maintenance
- Enable maintenance mode in Supabase
- All bookings will be paused

---

## Monitoring

- **Build logs**: `buildlog.txt` or CI/CD pipeline
- **Application logs**: Hostinger logs or `console.log` to stderr
- **Supabase logs**: Supabase dashboard → Logs
- **Cloudflare logs**: Cloudflare Analytics

---

## Final Build Configuration

- **Output**: `output: 'standalone'` in `next.config.ts`
- **Standalone server**: `.next/standalone/server.js`
- **Static assets**: `.next/static/`
- **No external process manager needed** — Node.js directly runs the standalone server

---

## Decision Summary

| Factor | Hostinger ✅ | Cloudflare ❌ |
|--------|-------------|---------------|
| Next.js SSR | Full | Limited |
| API Routes | Full | Not supported |
| Middleware | Full | Limited |
| Node.js Runtime | ✅ | ❌ |
| Complexity | Low | High |
| Reliability | High | Medium |
| Cost | Low | Low |
| Compatibility | 100% | ~30% |

**Decision**: Hostinger Node.js is the **only viable** deployment target for the current COS architecture.
