# VERIFIED P0 Repair Register

> Generated: 2026-09-10
> Status: VERIFIED against actual source code

## Methodology

Each P0 finding from the original audit was verified against actual source code.
Findings marked **FALSE POSITIVE** were confirmed as incorrect by the audit.
Findings marked **CONFIRMED** were verified as real vulnerabilities.

---

## FALSE POSITIVES — Audit Was Wrong

### FP-1: Admin routes lack authorization
- **Audit claim**: Admin routes have no authorization checks
- **Verified**: `apps/admin/src/middleware.ts` checks `super_admin`/`support` roles
- **Verified**: `apps/admin/src/lib/admin/auth.ts` has `requireAdmin()` with `PLATFORM_ROLES = ['super_admin', 'support']`
- **Status**: FALSE POSITIVE — no repair needed

### FP-2: Payment webhooks lack signature verification
- **Audit claim**: Payment webhooks accept unverified payloads
- **Verified**: `apps/web/src/app/api/webhooks/payments/route.ts` calls `verifyWebhookSignature()` from `@cos/payments` before processing
- **Verified**: Uses HMAC via `crypto.subtle`, timing-safe comparison
- **Status**: FALSE POSITIVE — no repair needed

### FP-3: Booking idempotency not implemented
- **Audit claim**: No idempotency key checking for bookings
- **Verified**: `apps/web/src/lib/public/booking.ts` has `createPublicBooking()` with `booking_idempotency` table lookup
- **Verified**: `supabase/migrations/00018_public_booking.sql` creates `booking_idempotency` table with `UNIQUE (clinic_id, idempotency_key)`
- **Status**: FALSE POSITIVE — no repair needed

### FP-4: CSRF not protected in public booking
- **Audit claim**: Public booking endpoints lack CSRF protection
- **Verified**: `apps/web/src/app/api/public/bookings/route.ts` uses `assertJsonRequest()`, `assertSameOrigin()`, `assertHoneypotEmpty()`
- **Verified**: `apps/web/src/app/api/public/patient/appointments/[appointmentId]/cancel/route.ts` uses same CSRF functions
- **Verified**: `apps/web/src/lib/api/security.ts` implements `assertJsonRequest`, `assertSameOrigin`, `assertHoneypotEmpty`
- **Status**: FALSE POSITIVE — no repair needed

### FP-5: `service.ts` has logic bug
- **Audit claim**: `process.env.SUPABASE_SERVICE_ROLE_KEY ? process.env.NEXT_PUBLIC_SUPABASE_URL : null` is a bug
- **Verified**: Logic is correct — only sets URL when service role key is present (both are needed for the service client)
- **Verified**: `apps/web/src/lib/supabase/service.ts` properly throws if either is missing
- **Status**: FALSE POSITIVE — no repair needed

---

## CONFIRMED TRUE POSITIVES — Repair Required

### CONF-1: WhatsApp webhook POST has no cryptographic signature verification
- **Severity**: HIGH
- **File**: `apps/web/src/app/api/communication/webhooks/whatsapp/route.ts`
- **Description**: The POST handler parses the JSON body directly without verifying the Meta cryptographic signature. Anyone can send fake webhook payloads, causing:
  - Fake patient messages inserted into conversations
  - Fake delivery status updates on notifications
  - Unauthorized conversation creation
- **Root cause**: No `crypto.subtle` HMAC verification in POST handler. Only GET has `WEBHOOK_VERIFY_TOKEN` check.
- **Fix**: Add HMAC signature verification using `crypto.subtle` (WebCrypto API) before processing the body. Use `META_WHATSAPP_WEBHOOK_SECRET` env var.
- **Pattern**: Same approach as `@cos/payments/src/crypto.ts` — compute HMAC-SHA256 of raw body, compare with `X-Hub-Signature-256` header using timing-safe comparison.

### CONF-2: `platform_events` INSERT policy is overly permissive
- **Severity**: MEDIUM
- **File**: `supabase/migrations/00019_billing_saas.sql` (lines 562-563)
- **Description**: `CREATE POLICY platform_events_insert ON platform_events FOR INSERT WITH CHECK (true)` — any authenticated user can insert into the platform events table.
- **Fix**: Change to `FOR INSERT WITH CHECK (is_platform_staff())` or restrict to specific service roles.
- **Note**: Platform events are typically written by Edge Functions, but the policy should not allow any authenticated user.

### CONF-3: RLS not enabled on `users` table
- **Severity**: HIGH
- **File**: `supabase/migrations/00004_auth_users.sql`
- **Description**: `users` table contains `email`, `phone`, `display_name` but has no RLS enabled. Any service client can read all user data.
- **Fix**: Add `ALTER TABLE users ENABLE ROW LEVEL SECURITY` and create policies:
  - SELECT: `auth.uid() = id OR is_platform_staff()`
  - UPDATE: `auth.uid() = id`

### CONF-4: RLS not enabled on `clinic_users` table
- **Severity**: HIGH
- **File**: `supabase/migrations/00005_clinic_structure.sql`
- **Description**: `clinic_users` contains role assignments linking users to clinics. No RLS enabled. The `get_current_clinic_id()` function queries this table — without RLS, any service client can see all clinic memberships.
- **Fix**: Add `ALTER TABLE clinic_users ENABLE ROW LEVEL SECURITY` and create policies:
  - SELECT: `auth.uid() = user_id OR is_platform_staff()`
  - INSERT/UPDATE: `auth.uid() = user_id OR is_platform_staff()`

### CONF-5: RLS not enabled on `booking_idempotency` table
- **Severity**: MEDIUM
- **File**: `supabase/migrations/00018_public_booking.sql`
- **Description**: `booking_idempotency` table created without RLS. Public booking writes to this table via service client, but without RLS, direct database access could bypass idempotency checks.
- **Fix**: Add `ALTER TABLE booking_idempotency ENABLE ROW LEVEL SECURITY` and create policies:
  - INSERT: `clinic_id = get_current_clinic_id()` (or `true` for service client writes)
  - SELECT: `clinic_id = get_current_clinic_id()`

### CONF-6: RLS not enabled on `reviews` table
- **Severity**: MEDIUM
- **File**: `supabase/migrations/00018_public_booking.sql`
- **Description**: `reviews` table has policies (`reviews_public_read`, `reviews_patient_insert`) but RLS was never enabled.
- **Fix**: Add `ALTER TABLE reviews ENABLE ROW LEVEL SECURITY`.

### CONF-7: RLS not enabled on `booking_events` table
- **Severity**: MEDIUM
- **File**: `supabase/migrations/00018_public_booking.sql`
- **Description**: `booking_events` table has indexes but no RLS. This is an analytics table but could leak funnel data.
- **Fix**: Add `ALTER TABLE booking_events ENABLE ROW LEVEL SECURITY` with tenant-isolation policies.

### CONF-8: RLS not enabled on `data_deletion_requests` table
- **Severity**: MEDIUM
- **File**: `supabase/migrations/00018_public_booking.sql`
- **Description**: `data_deletion_requests` has policies (`data_deletion_requests_patient_insert`, `data_deletion_requests_patient_select`) but RLS was never enabled.
- **Fix**: Add `ALTER TABLE data_deletion_requests ENABLE ROW LEVEL SECURITY`.

---

## VERIFIED NOT ISSUES

| Item | Status |
|------|--------|
| Security headers in `next.config.ts` | ✅ Present (X-Frame-Options, CSP, X-Content-Type-Options, etc.) |
| `requireClinicAccess()` in API routes | ✅ Validates clinic membership before access |
| Appointment route authorization | ✅ GET/PUT/DELETE all filter by `clinic_id` |
| `set_active_clinic()` SECURITY DEFINER | ✅ Validates membership before setting context |
| `log_super_admin_access()` trigger | ✅ Properly implemented as SECURITY DEFINER constraint trigger |
| `get_current_clinic_id()` | ✅ Uses `COALESCE` with session context fallback |
| `@cos/payments` `crypto.ts` | ✅ Uses WebCrypto, timing-safe comparison |
| `MetaWhatsAppProvider.verifyWebhook()` | ⚠️ Only structural validation, NOT cryptographic — should not be used for webhook verification |
| Rate limiting is process-local | ⚠️ Known architecture limitation for Vercel multi-instance deployment |

---

## Repair Priority

1. **P0**: CONF-1 (WhatsApp webhook signature) — Immediate security risk
2. **P0**: CONF-3, CONF-4 (users, clinic_users RLS) — Data exposure risk
3. **P1**: CONF-2 (platform_events INSERT policy) — Audit integrity risk
4. **P1**: CONF-5 through CONF-8 (RLS gaps on new tables) — Data exposure risk

---

## Environment Variables Required for Fixes

- `META_WHATSAPP_WEBHOOK_SECRET` — Meta webhook signing secret (for HMAC verification)
- Must be set in Vercel environment variables and Supabase Edge Function env vars
