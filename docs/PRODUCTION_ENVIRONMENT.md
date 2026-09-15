# Production Environment — COS on Cloudflare

## Environment Variables

All production secrets are stored as **Cloudflare Workers Secrets**.

### Required Secrets

```bash
wrangler secret put SUPABASE_URL
wrangler secret put SUPABASE_ANON_KEY
wrangler secret put SUPABASE_SERVICE_ROLE_KEY
wrangler secret put ALLOWED_ORIGIN
wrangler secret put META_WHATSAPP_WEBHOOK_VERIFY_TOKEN
wrangler secret put META_WHATSAPP_WEBHOOK_SECRET
# Add any other env vars from .env.example
```

### Local Development (.env.local)

```env
# Copy from .env.example and fill in real values
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
ALLOWED_ORIGIN=http://localhost:3000
META_WHATSAPP_WEBHOOK_VERIFY_TOKEN=
META_WHATSAPP_WEBHOOK_SECRET=
```

## Cloudflare Configuration

### Workers
- **Name**: `cos-web`
- **Route**: `cos.nilelink.app/*`
- **Runtime**: Node.js (compatibility flags: `["nodejs_compat"]`)
- **Compatibility Date**: `2025-01-01`

### DNS
- **Domain**: `cos.nilelink.app`
- **Proxy**: Cloudflare (orange cloud)
- **SSL**: Full (Strict)

### WAF Rules
- OWASP Core Rule Set enabled
- Bot management enabled
- Rate limiting rules at edge

### KV Namespace (for rate limiting)
```bash
wrangler kv:namespace create COS_RATE_LIMIT
```

## Supabase Configuration

### Database
- PostgreSQL with RLS enforced on all business tables
- All timestamps stored in UTC
- Soft delete pattern
- UUID primary keys
- Immutable audit logs in `data_access_logs`

### Auth
- Email/password authentication
- Session management via `@supabase/ssr`
- Cookie-based sessions compatible with Workers Node.js runtime

### Storage
- File uploads for medical documents, images
- Signed URLs for secure access
- RLS policies on storage buckets

### Edge Functions
- `process-job` — Scheduled job processing (currently stub)
- `send-notification` — Notification delivery (currently stub)
- `webhooks/stripe` — Stripe webhook handling (currently stub)

## Security Gates

### Pre-deployment
- [ ] `npm run typecheck` passes (7/7)
- [ ] `npm run lint` passes (0 errors)
- [ ] `npm run test` passes (407/407)
- [ ] `npm run build:cloudflare` succeeds
- [ ] No PII in API responses (verified)
- [ ] CORS uses `ALLOWED_ORIGIN` not wildcard (verified)
- [ ] All routes have `runtime = 'nodejs'` (verified)
- [ ] `output: 'standalone'` removed from next.config.ts (verified)

### Post-deployment
- [ ] Worker responds at `cos.nilelink.app`
- [ ] SSL certificate valid (Cloudflare Full Strict)
- [ ] Supabase RLS policies active
- [ ] Rate limiting functional
- [ ] WhatsApp webhook accessible
- [ ] Payment webhook accessible
- [ ] Admin panel accessible at `/admin`
- [ ] No console errors in browser devtools
- [ ] `wrangler tails` shows healthy invocations

## Monitoring & Observability

- **Cloudflare Workers Analytics**: Dashboard shows invocations, CPU time, duration
- **Cloudflare Logs**: `wrangler tails` for real-time log streaming
- **Supabase Dashboard**: Database performance, auth events, storage metrics
- **Error Tracking**: Cloudflare Workers exceptions logged automatically

## Data Access Logging

All sensitive data access is logged in the `data_access_logs` table per COS security policy. This is enforced at the Supabase RLS level and cannot be bypassed.

## Compliance Notes

- **Medical data**: PHI handling follows clinic compliance requirements
- **Audit trails**: Immutable audit logs track all data access
- **GDPR**: Patient data can be exported/deleted per request
- **No double-booking**: Database exclusion constraint prevents overbooking
