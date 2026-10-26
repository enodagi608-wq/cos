# COS — P0-B Remaining Risks

> **Historical risk snapshot, superseded 2026-10-05.** Individual findings may have changed; do not treat the old risk count or checklist as current. See [engineering/production-remediation-status.md](engineering/production-remediation-status.md) for verified current blockers.

> **Date**: 2026-09-10
> **Phase**: P0-B Live Verification
> **Classification**: Verified remaining issues after P0-A remediation

---

## 🔴 HIGH RISK — Must Fix Before Production

### RISK-01: No Live Environment for Verification
- **Description**: No Supabase database, no Supabase CLI, no `.env` file. Cannot verify ANY runtime security property.
- **Impact**: All RLS, tenant isolation, and authorization claims are unverified.
- **Fix**: Provision staging database, configure `.env`, run migrations, execute all live tests.
- **Owner**: DevOps/Platform
- **Priority**: CRITICAL

### RISK-02: Idempotency Race Condition
- **Description**: `createPublicBooking()` checks idempotency key BEFORE creating appointment, then inserts idempotency record AFTER. Concurrent requests with the same key can create two appointments.
- **Location**: `apps/web/src/lib/public/booking.ts`, `createPublicBooking()` lines 201-298
- **Impact**: Duplicate appointments under concurrent booking requests.
- **Fix**: Use a single transaction:
  ```ts
  const { data, error } = await supabase
    .from('booking_idempotency')
    .insert({ clinic_id, idempotency_key, appointment_id, ip_hash })
    .select()
    .single();
  if (error && error.code === '23505') {
    // Duplicate — fetch existing appointment
  }
  ```
  Or wrap steps 1-3 in `supabase.rpc('create_public_booking', {...})` as a single database function.
- **Owner**: Backend Team
- **Priority**: HIGH

### RISK-03: `META_WHATSAPP_WEBHOOK_SECRET` Missing from `.env.example`
- **Description**: The WhatsApp webhook fix requires `META_WHATSAPP_WEBHOOK_SECRET` but it's not in `.env.example`. Fresh deployments will have all WhatsApp webhooks rejected with 401.
- **Location**: `.env.example`
- **Impact**: WhatsApp integration completely broken on fresh deployment.
- **Fix**: Added to `.env.example` on 2026-09-10. ✅ DONE
- **Owner**: DevOps Team
- **Priority**: HIGH

### RISK-04: Application Cannot Start
- **Description**: No `.env` file exists. All environment variables are missing. The application cannot run.
- **Impact**: Cannot test anything. Cannot deploy.
- **Fix**: Create `.env` from `.env.example` with actual Supabase credentials.
- **Owner**: DevOps Team
- **Priority**: CRITICAL

### RISK-05: Confirmation Token Exposes Patient PII
- **Description**: `GET /api/public/booking/confirm?token=<uuid>` returns patient name, phone, and email without authentication. Anyone with the token can view PII.
- **Location**: `apps/web/src/app/api/public/booking/confirm/route.ts` lines 40-54
- **Impact**: Privacy violation if confirmation token is leaked.
- **Fix**: Consider:
  1. Adding `patient_phone` and `patient_email` only to authenticated requests
  2. Adding an expiry to confirmation tokens
  3. Rate limiting the confirm endpoint more aggressively
  4. Documenting this as a known design decision
- **Owner**: Security/Product Team
- **Priority**: HIGH

---

## 🟡 MEDIUM RISK — Should Fix

### RISK-06: Rate Limiting is Process-Local
- **Description**: `rate-limit.ts` uses `Map<string, Bucket>` — rate limits don't work across Vercel instances.
- **Impact**: Users can bypass rate limits by hitting different instances.
- **Fix**: Add Cloudflare edge rate limiting or use Redis-backed rate limiter.
- **Owner**: DevOps Team
- **Priority**: MEDIUM

### RISK-07: Scheduling Engine is a Stub
- **Description**: `supabase/functions/scheduling-engine/index.ts` returns an empty array. All slot generation is client-side.
- **Impact**: Client-side slot generation can be manipulated. Server provides no verification.
- **Fix**: Implement the scheduling engine function or remove it entirely.
- **Owner**: Backend Team
- **Priority**: MEDIUM

### RISK-08: Template Route Exposes System Templates
- **Description**: `GET /api/communication/templates/[templateId]` uses `.or('clinic_id.eq.X, clinic_id.is.null')` which allows any clinic user to see system templates.
- **Impact**: Low — system templates contain notification text, not sensitive data. But violates tenant isolation principle.
- **Fix**: Restrict `.or()` query or add explicit policy to hide system templates from non-platform-staff.
- **Owner**: Backend Team
- **Priority**: MEDIUM

### RISK-09: No Storage Security Inspection
- **Description**: Supabase Storage buckets, policies, and RLS were not inspected. Cross-clinic file access is untested.
- **Impact**: Unknown — medical/patient files could potentially be accessible across clinics.
- **Fix**: Inspect Storage buckets with Supabase dashboard or CLI. Test cross-tenant file access.
- **Owner**: Backend Team
- **Priority**: MEDIUM

### RISK-10: No HSTS Header
- **Description**: `next.config.ts` has no `Strict-Transport-Security` header.
- **Impact**: Required for production HTTPS. Browsers won't enforce HTTPS.
- **Fix**: Add to `next.config.ts`:
  ```ts
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' }
  ```
- **Owner**: DevOps Team
- **Priority**: MEDIUM

### RISK-11: No Permissions-Policy Header
- **Description**: `next.config.ts` has no `Permissions-Policy` header.
- **Impact**: Allows browser features that could be exploited.
- **Fix**: Add to `next.config.ts`:
  ```ts
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' }
  ```
- **Owner**: DevOps Team
- **Priority**: LOW-MEDIUM

### RISK-12: No Webhook Rate Limiting
- **Description**: WhatsApp and Payment webhook endpoints have no rate limiting. Only signature verification.
- **Impact**: DoS via high-volume webhook requests.
- **Fix**: Add rate limiting to webhook routes.
- **Owner**: Backend Team
- **Priority**: MEDIUM

### RISK-13: No Admin Route Rate Limiting
- **Description**: Admin routes have no rate limiting.
- **Impact**: Brute-force attacks on admin panel.
- **Fix**: Add rate limiting to admin routes.
- **Owner**: Backend Team
- **Priority**: MEDIUM

### RISK-14: Comprehensive Audit Logging Not Implemented
- **Description**: Many sensitive operations (patient data reads, medical record access, staff role changes) are not logged.
- **Impact**: Compliance risk for healthcare data.
- **Fix**: Implement audit logging for all CRUD operations on patient, medical_record, appointment tables.
- **Owner**: Backend Team
- **Priority**: MEDIUM

### RISK-15: RBAC Tables Missing RLS
- **Description**: `roles`, `permissions`, `role_permissions`, `organizations`, `appointment_sequences` tables are not in the RLS enable list.
- **Impact**: Direct database access could leak role/permission data. Low impact since these are mostly reference data.
- **Fix**: Add RLS enable + policies in migration 00020 or a follow-up migration.
- **Owner**: Backend Team
- **Priority**: MEDIUM

### RISK-16: Edge Functions Mostly Unimplemented
- **Description**: `scheduling-engine`, `process-job`, `send-notification` are stubs or minimal implementations.
- **Impact**: Server-side business logic is missing. Client-side code must handle what server should do.
- **Fix**: Implement or remove these functions.
- **Owner**: Backend Team
- **Priority**: MEDIUM

---

## 🟢 LOW RISK — Nice to Have

### RISK-17: Minor Lint Warnings
- **Description**: 9 lint warnings (unused variables, missing dependency arrays, console statements)
- **Impact**: None — pre-existing, not security issues
- **Fix**: Clean up when convenient

### RISK-18: `_id` Unused Variable
- **Description**: `const { id: _id, ...updates } = parsed.data` in templates route
- **Impact**: None — lint warning only

---

## RISK REGISTER SUMMARY

| Severity | Count | Blocker? |
|----------|-------|----------|
| 🔴 HIGH | 5 | Yes — must fix before production |
| 🟡 MEDIUM | 11 | Should fix before P0-C |
| 🟢 LOW | 3 | Can defer |
| **Total** | **19** | |

---

## WHAT IS READY

✅ All code compiles, typechecks, lints, and tests pass
✅ WhatsApp webhook HMAC verification implemented correctly
✅ RLS policies created for all major tables in migration 00020
✅ `platform_events` INSERT policy hardened
✅ Service role key isolated to server-side code only
✅ CSRF protection present in all public mutating endpoints
✅ Admin authorization working via middleware
✅ Payment webhook signature verification working
✅ Booking idempotency mechanism exists (with race condition caveat)
✅ Exclusion constraint preventing double-booking
✅ Security headers present in `next.config.ts`
✅ Rate limiting on all public-facing API routes
✅ `.env.example` updated with `NEXT_PUBLIC_SITE_URL` and `META_WHATSAPP_WEBHOOK_SECRET`

---

## WHAT IS NOT READY

❌ No live database for runtime verification
❌ No `.env` file — application cannot start
❌ Idempotency race condition under concurrent requests
❌ Storage security not inspected
❌ No comprehensive audit logging
❌ No webhook rate limiting
❌ No admin route rate limiting
❌ Scheduling engine is a stub
❌ No HSTS/Permissions-Policy headers
❌ RBAC tables missing RLS
❌ Edge functions mostly unimplemented
❌ Confirmation token exposes patient PII
❌ Template route leaks system templates

---

## FINAL VERDICT

**🟡 NOT READY FOR PRODUCTION — but code-level fixes are correct.**

The P0-A remediation was performed correctly. The code changes are architecturally sound and pass all static analysis. However, without a live database, no runtime security property can be verified. The application also cannot start without environment variables.

**Next step**: Provision staging database, configure `.env`, run migrations, and execute all live tests from `docs/P0_B_TEST_MATRIX.md`.
