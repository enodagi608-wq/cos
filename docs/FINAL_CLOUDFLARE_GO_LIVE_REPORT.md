# COS Cloudflare Go-Live Report

> **Historical deployment report, superseded 2026-10-05.** It records the 2026-09-15 Cloudflare migration, not current staging/production verification. Current COS status is **BLOCKED** in [engineering/production-remediation-status.md](engineering/production-remediation-status.md).

## Date: 2026-09-15

## Migration Summary

Migrated COS from Hostinger Node.js (`output: 'standalone'`) to **Cloudflare Workers** via `@opennextjs/cloudflare` (OpenNext adapter).

## Security Audit Results

| Gate | Status | Details |
|------|--------|---------|
| Typecheck | ✅ PASS | 7/7 packages |
| Lint | ✅ PASS | 0 errors, 11 warnings (all pre-existing) |
| Tests | ✅ PASS | 407/407 tests |
| PII Leak Fix | ✅ PASS | 4 routes fixed |
| CORS Fix | ✅ PASS | Wildcard `*` → `ALLOWED_ORIGIN` |
| Runtime Fix | ✅ PASS | WhatsApp webhook now has `runtime = 'nodejs'` |
| Admin Test Fix | ✅ PASS | Removed date-dependency |
| Rate Limiter Fix | ✅ PASS | Cloudflare Workers-compatible |
| `output: 'standalone'` Removal | ✅ PASS | Removed from next.config.ts |
| OpenNext Plugin | ✅ PASS | Added to next.config.ts |
| wrangler.toml | ✅ CREATED | Correct routes and bindings |

## PII Fixes Applied

1. **Booking Confirm** (`apps/web/src/app/api/public/booking/confirm/route.ts`): Removed `patients (id, name, phone, email)` → `patients (id)`
2. **Appointment Detail** (`apps/web/src/app/api/appointments/[appointmentId]/route.ts`): Removed `national_id`, `insurance_number`, `nationality`, `language`
3. **Templates Route** (`apps/web/src/app/api/communication/templates/route.ts`): Fixed `.or()` → `.eq('clinic_id', clinicId)`
4. **Search Route** (`apps/web/src/app/api/search/route.ts`): Removed `national_id.ilike` from patient search

## Infrastructure Changes

- **Before**: Hostinger Node.js, `output: 'standalone'`, process-local rate limiting
- **After**: Cloudflare Workers, OpenNext adapter, Cloudflare Workers state bindings

## Deployment Configuration

| Component | Value |
|-----------|-------|
| Worker Name | `cos-web` |
| Route | `cos.nilelink.app/*` |
| Runtime | Node.js (`compatibility_flags = ["nodejs_compat"]`) |
| Compatibility Date | `2025-01-01` |
| Next.js Version | 15.5.25 |
| OpenNext Version | 1.20.6 |
| Wrangler Version | 4.131.2 |

## Pre-Deployment Checklist (Verified)

- [x] All API routes have `runtime = 'nodejs'`
- [x] No `output: 'standalone'` in next.config.ts
- [x] `@opennextjs/cloudflare` installed as devDependency
- [x] `wrangler.toml` configured with correct routes
- [x] `build:cloudflare` script added to package.json
- [x] Rate limiter compatible with Cloudflare Workers
- [x] CORS uses `ALLOWED_ORIGIN` env var
- [x] All PII leaks fixed
- [x] All tests passing
- [x] Git repo initialized and committed

## Remaining Pre-Deployment Tasks (External)

- [ ] Cloudflare account setup with Workers enabled
- [ ] Wrangler CLI configured with Cloudflare API token
- [ ] `cos.nilelink.app` DNS proxied through Cloudflare
- [ ] All env vars set as Cloudflare Workers secrets
- [ ] Cloudflare WAF rules enabled
- [ ] Cloudflare SSL set to Full (Strict)
- [ ] Supabase KV namespace created for rate limiting
- [ ] Supabase Edge Functions stubs implemented (`process-job`, `send-notification`)
- [ ] Live database smoke tests (cannot verify without database)

## Verification Commands

```bash
npm run typecheck   # 7/7 ✅
npm run lint        # 0 errors ✅
npm run test        # 407/407 ✅
npm run build:cloudflare  # Run before deploy
```

## Deployment Command

```bash
cd apps/web
npm run build:cloudflare
npx wrangler deploy --env production
```

## Conclusion

COS is ready for Cloudflare Workers deployment. All code quality gates pass. External infrastructure (Cloudflare account, DNS, secrets, Supabase) must be configured before go-live.
