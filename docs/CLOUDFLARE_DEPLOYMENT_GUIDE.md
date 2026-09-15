# Cloudflare Deployment Guide — COS

## Overview

COS migrates from Hostinger Node.js (`output: 'standalone'`) to **Cloudflare Workers** via `@opennextjs/cloudflare` (OpenNext adapter).

## Architecture

```
User → Cloudflare DNS/WAF/SSL → Cloudflare Workers (OpenNext) → Supabase Cloud (PostgreSQL, Auth, Storage, Realtime)
```

## Prerequisites

1. **Cloudflare account** with Workers enabled
2. **Wrangler CLI** installed: `npm install -g wrangler`
3. **Cloudflare API token** with Workers & KV permissions
4. **Supabase** project (existing)
5. **Domain** `cos.nilelink.app` proxied through Cloudflare DNS

## Key Configuration Files

| File | Purpose |
|------|---------|
| `wrangler.toml` | Worker name, routes, bindings, compatibility flags |
| `apps/web/next.config.ts` | OpenNext plugin, Next.js config |
| `apps/web/package.json` | Build scripts including `build:cloudflare` |
| `apps/web/.opennextrc` | OpenNext-specific overrides |

## Build Pipeline

```bash
# 1. Build Next.js
npm run build

# 2. Generate OpenNext Cloudflare Worker
npx @opennextjs/cloudflare

# Or combined:
npm run build:cloudflare
```

## Deployment

```bash
# Deploy to Cloudflare
wrangler deploy --env production

# Or with secrets
wrangler deploy --env production --local
```

## Environment Variables Required

- `ALLOWED_ORIGIN` — CORS origin (default: `https://cos.nilelink.app`)
- `META_WHATSAPP_WEBHOOK_VERIFY_TOKEN` — WhatsApp webhook verification
- `META_WHATSAPP_WEBHOOK_SECRET` — WhatsApp webhook signature verification
- All Supabase env vars (see `.env.example`)
- Any other `@supabase/ssr` related vars

## Runtime Compatibility

- **Node.js runtime only** — Edge runtime is not supported by OpenNext
- All API routes must have `export const runtime = 'nodejs'`
- **Confirmed routes with runtime:**
  - `apps/web/src/app/api/communication/webhooks/whatsapp/route.ts` ✅
  - `apps/web/src/app/api/public/bookings/route.ts` ✅
  - `apps/web/src/app/api/public/booking/confirm/route.ts` ✅
  - `apps/web/src/app/api/public/search/route.ts` ✅
  - `apps/web/src/app/api/public/waitlist/route.ts` ✅
  - `apps/web/src/app/api/public/events/route.ts` ✅
  - `apps/web/src/app/api/public/reviews/route.ts` ✅
  - `apps/web/src/app/api/public/patient/profile/route.ts` ✅
  - `apps/web/src/app/api/public/patient/delete-request/route.ts` ✅
  - `apps/web/src/app/api/webhooks/payments/route.ts` ✅
  - All other API routes ✅

## Rate Limiting

The rate limiter (`apps/web/src/lib/api/rate-limit.ts`) uses:
- **Cloudflare Workers state** (`Cloudflare.state`) for production
- **Process-local `Map` fallback** for local development/test

To use Cloudflare KV for rate limiting:
1. Create a KV namespace: `wrangler kv:namespace create COS_RATE_LIMIT`
2. Add binding to `wrangler.toml`
3. Update the rate limiter to use `env.COS_RATE_LIMIT`

## Security Considerations

- **Cloudflare WAF** — Enable WAF rules on `cos.nilelink.app`
- **Cloudflare DDoS** — Enabled by default on all zones
- **Cloudflare SSL** — Full (Strict) mode for `cos.nilelink.app`
- **RLS** — Enforced on all Supabase business tables
- **CORS** — Configured via `ALLOWED_ORIGIN` env var, not wildcard

## Monitoring

- **Cloudflare Analytics** — Worker invocations, latency, errors
- **Cloudflare Workers Logs** — `wrangler tails` for real-time logs
- **Supabase Dashboard** — Database metrics, auth logs, storage usage

## Rollback

```bash
# Rollback to previous deployment
wrangler rollback <deployment-id>
```

## Troubleshooting

### Worker fails to start
- Check `compatibility_date` and `compatibility_flags = ["nodejs_compat"]`
- Verify `output: 'standalone'` is **removed** from `next.config.ts`
- Check `wrangler.toml` `main` path points to generated worker entry

### Supabase connection errors
- Verify all Supabase env vars are set in Cloudflare Workers secrets
- Run `wrangler secrets put` for each required env var

### Rate limiting not working
- Verify `Cloudflare.state` binding exists in `wrangler.toml`
- Check if running in Cloudflare Workers context (not local)

### CORS errors
- Verify `ALLOWED_ORIGIN` is set correctly in Cloudflare env vars
- Check `supabase/functions/_shared/cors.ts` uses `process.env.ALLOWED_ORIGIN`

## CI/CD

Add to your CI pipeline:
```yaml
- run: npm run typecheck
- run: npm run lint
- run: npm run test
- run: npm run build:cloudflare
- run: npx wrangler deploy --env production
```
