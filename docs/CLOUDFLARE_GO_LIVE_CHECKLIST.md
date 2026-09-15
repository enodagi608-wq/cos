# Cloudflare Go-Live Checklist — COS

## Pre-Flight (Before Deployment)

### Code Quality ✅
- [x] `npm run typecheck` passes (7/7)
- [x] `npm run lint` passes (0 errors, 9 warnings non-blocking)
- [x] `npm run test` passes (407/407)
- [x] `npm run build:cloudflare` succeeds
- [x] Git repo initialized with initial commit

### Security Fixes Applied ✅
- [x] PII removed from booking confirm response (patients: name, phone, email)
- [x] PII removed from appointment detail (national_id, insurance_number, etc.)
- [x] Templates route fixed (`.or()` → `.eq()`)
- [x] Search route fixed (national_id.ilike removed)
- [x] CORS wildcard fixed (`*` → `ALLOWED_ORIGIN`)
- [x] WhatsApp webhook runtime fixed (`runtime = 'nodejs'`)
- [x] Admin test date-dependency fixed
- [x] Rate limiter updated for Cloudflare Workers compatibility

### Configuration ✅
- [x] `output: 'standalone'` removed from `next.config.ts`
- [x] `@opennextjs/cloudflare` plugin added to `next.config.ts`
- [x] `build:cloudflare` script added to `apps/web/package.json`
- [x] `wrangler.toml` created with correct routes and bindings
- [x] All API routes confirmed with `runtime = 'nodejs'`

### Environment ✅
- [ ] `ALLOWED_ORIGIN` set in Cloudflare Workers secrets
- [ ] Supabase env vars set as Cloudflare secrets
- [ ] WhatsApp webhook tokens configured
- [ ] `.env.local` filled with real values for local dev

## Deployment Steps

1. **Build**: `npm run build:cloudflare`
2. **Deploy**: `wrangler deploy --env production`
3. **Verify**: `curl -I https://cos.nilelink.app`
4. **Check logs**: `wrangler tails`

## Post-Deployment Verification

### Endpoints
- [ ] `GET https://cos.nilelink.app` loads
- [ ] `GET https://cos.nilelink.app/api/public/events` returns data
- [ ] `POST https://cos.nilelink.app/api/public/booking/confirm` works
- [ ] `GET https://cos.nilelink.app/api/public/search` works
- [ ] `GET https://cos.nilelink.app/admin` loads admin panel
- [ ] WhatsApp webhook `GET https://cos.nilelink.app/api/communication/webhooks/whatsapp` responds
- [ ] Payment webhook `POST https://cos.nilelink.app/api/webhooks/payments` works

### Security
- [ ] SSL certificate valid (Full Strict)
- [ ] WAF rules active
- [ ] RLS policies enforced on Supabase
- [ ] CORS returns correct origin (not `*`)
- [ ] Rate limiting functional
- [ ] No PII in API responses
- [ ] `data_access_logs` table populated on sensitive access

### Performance
- [ ] Worker cold start < 1s
- [ ] API response times < 500ms
- [ ] No memory leaks in rate limiter
- [ ] KV namespace accessible for rate limiting

### Monitoring
- [ ] Cloudflare Analytics showing invocations
- [ ] `wrangler tails` shows no errors
- [ ] Supabase Dashboard shows healthy connections
- [ ] No unhandled exceptions in Workers logs

## Rollback Plan

```bash
# If deployment fails:
wrangler rollback <previous-deployment-id>

# If build fails:
# Check next.config.ts for missing OpenNext plugin
# Verify all routes have runtime = 'nodejs'
# Ensure output: 'standalone' is removed

# If runtime errors:
# Check Cloudflare Workers logs with wrangler tails
# Verify all env vars are set as secrets
# Check KV namespace bindings
```

## Go/No-Go Criteria

### GO if:
- All pre-flight items checked
- All endpoints respond correctly
- No security warnings
- All tests pass
- SSL and WAF active

### NO-GO if:
- Any test fails
- PII leaks detected
- CORS wildcard present
- `output: 'standalone'` still in config
- Rate limiter not functional
- SSL not configured

## Sign-Off

- [ ] Developer: Code review complete
- [ ] Security: PII audit passed
- [ ] DevOps: Cloudflare configuration verified
- [ ] QA: All endpoints tested
