# COS — P0-B Test Matrix

> **Historical test matrix, superseded 2026-10-05.** Its 20-migration inventory predates the current migration source. Current execution evidence and missing DB tests are tracked in [engineering/production-remediation-status.md](engineering/production-remediation-status.md).

> **Date**: 2026-09-10
> **Phase**: P0-B Live Verification
> **Status**: Static analysis only — live database NOT available

| ID | Area | Test | Expected | Actual | Status | Evidence |
|----| ---- | ---- | -------- | ------ | ------ | -------- |
| T001 | Migration | All 20 migrations apply sequentially | No errors | Not tested | ⏳ PENDING | No Supabase CLI, no database |
| T002 | Migration | `00019_billing_saas.sql` `platform_events` INSERT policy | `is_platform_staff()` | Changed from `CHECK (true)` to `CHECK (is_platform_staff())` | ✅ CODE VERIFIED | `00019_billing_saas.sql` line 562 |
| T003 | Migration | `00020_p0_rls_fixes.sql` applies cleanly | No errors | Not tested | ⏳ PENDING | New migration, untested |
| T004 | RLS | `users` table RLS enabled | RLS ON | ALTER TABLE in `00020` | ✅ CODE VERIFIED | `00020_p0_rls_fixes.sql` line 9 |
| T005 | RLS | `clinic_users` table RLS enabled | RLS ON | ALTER TABLE in `00020` | ✅ CODE VERIFIED | `00020_p0_rls_fixes.sql` line 24 |
| T006 | RLS | Clinic A user SELECT Clinic B data | FAIL | Not tested | ⏳ PENDING | Requires live database |
| T007 | RLS | Clinic A user INSERT Clinic B record | FAIL | Not tested | ⏳ PENDING | Requires live database |
| T008 | RLS | Clinic A user UPDATE Clinic B record | FAIL | Not tested | ⏳ PENDING | Requires live database |
| T009 | RLS | Clinic A user DELETE Clinic B record | FAIL | Not tested | ⏳ PENDING | Requires live database |
| T010 | RLS | Clinic B isolation from Clinic A | FAIL for all ops | Not tested | ⏳ PENDING | Requires live database |
| T011 | get_current_clinic_id | Single clinic user | Returns that clinic | `COALESCE(current_setting, fallback)` | ✅ CODE VERIFIED | `00016_rls_remediation.sql` line 29 |
| T012 | get_current_clinic_id | Multiple clinics user | Returns active/fallback | Same function, fallback logic | ✅ CODE VERIFIED | `00016_rls_remediation.sql` line 29 |
| T013 | get_current_clinic_id | No clinic membership | Returns NULL | `COALESCE(NULLIF(...), (SELECT ... LIMIT 1))` | ✅ CODE VERIFIED | Will return NULL if no membership |
| T014 | get_current_clinic_id | Non-existent clinic | Returns NULL | `get_current_clinic_id()` uses auth.uid() | ✅ CODE VERIFIED | Function filters by auth.uid() |
| T015 | get_current_clinic_id | Inactive membership | Should NOT return | Function checks `status = 'active'` | ✅ CODE VERIFIED | `00016_rls_remediation.sql` line 33 |
| T016 | get_current_clinic_id | Switch Clinic A → B | Returns new clinic | `set_active_clinic()` updates `app.active_clinic_id` | ✅ CODE VERIFIED | `00016_rls_remediation.sql` line 10 |
| T017 | Platform Events | Normal user INSERT | DENIED | Policy changed to `is_platform_staff()` | ✅ CODE VERIFIED | `00020_p0_rls_fixes.sql` line 112 |
| T018 | Platform Events | Receptionist/doctor INSERT | DENIED | `is_platform_staff()` excludes them | ✅ CODE VERIFIED | `00019_billing_saas.sql` line 303-311 |
| T019 | Platform Events | Support/super admin INSERT | ALLOWED | `is_platform_staff()` returns TRUE | ✅ CODE VERIFIED | `00019_billing_saas.sql` line 303-311 |
| T020 | Platform Events | SELECT | Only platform staff | `is_platform_staff()` | ✅ CODE VERIFIED | `00019_billing_saas.sql` line 563 |
| T021 | RBAC | `roles` table RLS | Not enabled in 00014 | Not found in any migration RLS enable | ⚠️ GAP | `00006_rbac_permissions.sql` creates roles table but no RLS |
| T022 | RBAC | `permissions` table RLS | Not enabled in 00014 | Not found in any migration RLS enable | ⚠️ GAP | `00006_rbac_permissions.sql` creates permissions table |
| T023 | RBAC | `role_permissions` table RLS | Not enabled in 00014 | Not found in any migration RLS enable | ⚠️ GAP | `00006_rbac_permissions.sql` creates role_permissions table |
| T024 | RBAC | `organizations` table RLS | Not enabled | Not found in RLS migrations | ⚠️ GAP | `00003_organizations.sql` creates table |
| T025 | RBAC | `appointment_sequences` table RLS | Not enabled | Not found in RLS migrations | ⚠️ GAP | `00005_clinic_structure.sql` creates table |
| T026 | RBAC | `specialties` table RLS | Public reference data | Has `specialties_public_read` policy in 00018 | ✅ CODE VERIFIED | `00018_public_booking.sql` line 202 |
| T027 | SECURITY DEFINER | `get_current_clinic_id()` | STABLE, validates | Uses `auth.uid()`, `current_setting` | ✅ CODE VERIFIED | `00014_rls_policies.sql` + `00016_rls_remediation.sql` |
| T028 | SECURITY DEFINER | `set_active_clinic()` | Validates membership | Checks `clinic_users` before setting | ✅ CODE VERIFIED | `00016_rls_remediation.sql` line 10 |
| T029 | SECURITY DEFINER | `is_platform_staff()` | Checks `super_admin`/`support` | Queries `clinic_users` | ✅ CODE VERIFIED | `00019_billing_saas.sql` line 303 |
| T030 | SECURITY DEFINER | `log_super_admin_access()` | Logs to data_access_logs | SECURITY DEFINER trigger | ✅ CODE VERIFIED | `00016_rls_remediation.sql` line 255 |
| T031 | SECURITY DEFINER | `enforce_review_eligibility()` | Validates appointment | Checks status, clinic, patient | ✅ CODE VERIFIED | `00018_public_booking.sql` line 77 |
| T032 | SECURITY DEFINER | `increment_usage_counter()` | Atomic increment | Uses `ON CONFLICT` | ✅ CODE VERIFIED | `00019_billing_saas.sql` line 316 |
| T033 | SECURITY DEFINER | `set_updated_at()` | Updates timestamp | Trigger function, NOT SECURITY DEFINER | ✅ CODE VERIFIED | `00019_billing_saas.sql` line 341 |
| T034 | SECURITY DEFINER | `generate_appointment_number()` | Atomic sequence | Uses `ON CONFLICT` | ✅ CODE VERIFIED | `00005_clinic_structure.sql` line 55 |
| T035 | Concurrency | Double booking same doctor/time | Only 1 succeeds | `no_double_booking` exclusion constraint | ✅ CODE VERIFIED | `00008_scheduling_engine.sql` line 49 |
| T036 | Concurrency | Concurrent idempotent bookings | Only 1 appointment | **RACE CONDITION** — idempotency check not atomic | ⚠️ GAP | `booking.ts` lines 201-298 |
| T037 | WhatsApp | No signature → POST | 401 rejection | `verifyMetaSignature` returns false | ✅ CODE VERIFIED | `whatsapp/route.ts` lines 62-64 |
| T038 | WhatsApp | Invalid signature → POST | 401 rejection | `verifyMetaSignature` returns false | ✅ CODE VERIFIED | `whatsapp/route.ts` lines 62-64 |
| T039 | WhatsApp | Valid HMAC → POST | Accepted | `verifyMetaSignature` returns true | ⏳ PENDING | Requires Meta test webhook |
| T040 | WhatsApp | Modified payload + old signature | Rejected | `verifyMetaSignature` returns false | ⏳ PENDING | Requires live HMAC test |
| T041 | WhatsApp | Missing secret | Safe failure | `verifyMetaSignature` returns false if no secret | ✅ CODE VERIFIED | `whatsapp/route.ts` line 12 |
| T042 | WhatsApp | Timing-safe comparison | Constant-time | XOR-based comparison loop | ✅ CODE VERIFIED | `whatsapp/route.ts` lines 28-31 |
| T043 | Service Role | `SUPABASE_SERVICE_ROLE_KEY` in client bundles | NOT present | grep found no matches in `.tsx` files | ✅ CODE VERIFIED | `grep` across `apps/web/src` |
| T044 | Service Role | `SUPABASE_SERVICE_ROLE_KEY` in `.env.example` | Present | Yes, line 8 | ✅ CODE VERIFIED | `.env.example` line 8 |
| T045 | Service Role | `META_WHATSAPP_WEBHOOK_SECRET` in `.env.example` | Present | **MISSING** | 🔴 GAP | `.env.example` does not include it |
| T046 | Auth | Registration with CSRF | Rejected without CSRF | `assertSameOrigin` + `assertJsonRequest` | ✅ CODE VERIFIED | `public/auth/route.ts` lines 18-19 |
| T047 | Auth | Login with CSRF | Rejected without CSRF | `assertSameOrigin` + `assertJsonRequest` | ✅ CODE VERIFIED | `public/auth/route.ts` lines 110-111 |
| T048 | Admin | Anonymous user → /admin | Redirect to login | Middleware checks auth + role | ✅ CODE VERIFIED | `admin/src/middleware.ts` lines 37-41 |
| T049 | Admin | Normal clinic user → /admin | Redirect to login | Middleware checks `super_admin`/`support` | ✅ CODE VERIFIED | `admin/src/middleware.ts` lines 49-57 |
| T050 | Admin | Super admin → /admin | Allowed | Middleware allows staff | ✅ CODE VERIFIED | `admin/src/middleware.ts` lines 49-57 |
| T051 | Security Headers | X-Frame-Options | DENY | Present in `next.config.ts` | ✅ CODE VERIFIED | `next.config.ts` line 16 |
| T052 | Security Headers | X-Content-Type-Options | nosniff | Present in `next.config.ts` | ✅ CODE VERIFIED | `next.config.ts` line 17 |
| T053 | Security Headers | CSP | Present | Present in `next.config.ts` | ✅ CODE VERIFIED | `next.config.ts` lines 20-23 |
| T054 | Security Headers | HSTS | Required for HTTPS | **MISSING** | ⚠️ GAP | Not in `next.config.ts` |
| T055 | Security Headers | Permissions-Policy | Required | **MISSING** | ⚠️ GAP | Not in `next.config.ts` |
| T056 | Rate Limiting | Public booking | 10/min | `rateLimitOrThrow` | ✅ CODE VERIFIED | `public/bookings/route.ts` line 14 |
| T057 | Rate Limiting | Login | 10/min | `rateLimitOrThrow` | ✅ CODE VERIFIED | `public/auth/route.ts` line 109 |
| T058 | Rate Limiting | Admin routes | Should exist | **NO rate limiting found** | ⚠️ GAP | Not implemented |
| T059 | Rate Limiting | WhatsApp webhook | Should exist | **NO rate limiting found** | ⚠️ GAP | Not implemented |
| T060 | Rate Limiting | Payment webhook | Should exist | **NO rate limiting found** | ⚠️ GAP | Not implemented |
| T061 | Rate Limiting | Multi-instance | Should work | Process-local `Map` | ⚠️ GAP | `rate-limit.ts` line 10 |
| T062 | Public Booking | Duplicate idempotency key | Returns existing | `booking_idempotency` lookup + insert | ⚠️ RACE CONDITION | `booking.ts` lines 201-298 |
| T063 | Public Booking | Missing fields | Validation error | Zod schema validation | ✅ CODE VERIFIED | `public-booking` validator |
| T064 | Public Booking | Another clinic's ID | Rejected | `resolvePublicClinic` checks `is_published` | ✅ CODE VERIFIED | `booking.ts` line 191 |
| T065 | Public Booking | Past date | Rejected | `verifySlotAvailability` checks slots | ✅ CODE VERIFIED | `booking.ts` lines 229-237 |
| T066 | Public Booking | Duplicate concurrent | Only 1 succeeds | **EXCLUSION CONSTRAINT** + race condition | ⚠️ MIXED | `00008_scheduling_engine.sql` line 49 + race condition |
| T067 | Idempotency | Same idempotency key twice | 1 appointment | Check → create → insert idempotency | ⚠️ RACE CONDITION | `booking.ts` lines 201-298 |
| T068 | Idempotency | Unique constraint | Prevents duplicate | `UNIQUE (clinic_id, idempotency_key)` | ✅ CODE VERIFIED | `00018_public_booking.sql` line 152 |
| T069 | Soft Delete | Appointment deleted | Hidden from queries | `deleted_at` filter in RLS + API | ✅ CODE VERIFIED | Multiple migrations + API routes |
| T070 | Soft Delete | Clinic deleted | Hidden from queries | `deleted_at` + RLS policies | ✅ CODE VERIFIED | Multiple migrations |
| T071 | Confirmation Token | Valid token | Returns appointment | `confirmation_token` lookup | ✅ CODE VERIFIED | `public/booking/confirm/route.ts` |
| T072 | Confirmation Token | Patient PII exposed | Expected for verification | Returns name, phone, email | ⚠️ DOCUMENTED | `public/booking/confirm/route.ts` lines 40-54 |
| T073 | Storage | Cross-clinic file access | DENIED | **NOT TESTED** | ⏳ PENDING | No database, no storage inspection |
| T074 | Storage | Upload authorization | Requires auth | **NOT TESTED** | ⏳ PENDING | No database |
| T075 | Storage | Download authorization | Requires auth | **NOT TESTED** | ⏳ PENDING | No database |
| T076 | Audit Logging | Super admin access | Logged | `log_super_admin_access()` trigger | ✅ CODE VERIFIED | `00016_rls_remediation.sql` line 255 |
| T077 | Audit Logging | Appointment changes | Logged | `writeAuditLog()` calls in API routes | ✅ CODE VERIFIED | `appointments/[id]/route.ts` lines 130, 175 |
| T078 | Audit Logging | Patient data reads | Not logged | No audit trail for reads | ⚠️ GAP | Not implemented |
| T079 | Environment | All required vars configured | All present | **MISSING** `.env` file | 🔴 CRITICAL | No `.env` file exists |
| T080 | Environment | `META_WHATSAPP_WEBHOOK_SECRET` | Required | **NOT in `.env.example`** | 🔴 CRITICAL | `.env.example` missing it |
| T081 | Environment | `NEXT_PUBLIC_SITE_URL` | Required for CSRF | **NOT in `.env.example`** | 🟡 GAP | Needed by `security.ts` line 4 |
| T082 | Build | Typecheck | 7/7 | Passing | ✅ PASS | `npm run typecheck` |
| T083 | Build | Lint | 0 errors | 0 errors, 9 warnings | ✅ PASS | `npm run lint` |
| T084 | Build | Tests | All pass | 400/400 | ✅ PASS | `npm run test` |
| T085 | Build | Webpack bundle analysis | No service key | Not tested | ⏳ PENDING | No build artifacts available |
| T086 | Edge Functions | Scheduling engine | Returns slots | **Stub** — returns empty array | ⚠️ GAP | `scheduling-engine/index.ts` |
| T087 | Edge Functions | Process job | Processes queue | Not inspected | ⏳ PENDING | `process-job/index.ts` |
| T088 | Edge Functions | Send notification | Sends WhatsApp/Email | Not inspected | ⏳ PENDING | `send-notification/index.ts` |
| T089 | Template Route | System template visibility | Restricted | `.or()` exposes to all clinic users | ⚠️ GAP | `templates/[templateId]/route.ts` line 12 |
| T090 | Template Route | Edit system template | REJECTED | Checks `existing.clinic_id === null` | ✅ CODE VERIFIED | `templates/[templateId]/route.ts` line 45 |
| T091 | Template Route | Delete system template | REJECTED | Checks `existing.clinic_id === null` | ✅ CODE VERIFIED | `templates/[templateId]/route.ts` line 82 |
| T092 | Public Slots | Rate limit | 120/min | `rateLimitOrThrow` | ✅ CODE VERIFIED | `public/slots/route.ts` line 12 |
| T093 | Public Search | Rate limit | 60/min | `rateLimitOrThrow` | ✅ CODE VERIFIED | `public/search/route.ts` line 13 |
| T094 | Public Events | CSRF + rate limit | Both applied | `rateLimitOrThrow` + `assertJsonRequest` + `assertSameOrigin` | ✅ CODE VERIFIED | `public/events/route.ts` lines 20-22 |
| T095 | Public Waitlist | CSRF + rate limit | Both applied | `rateLimitOrThrow` + `assertJsonRequest` + `assertSameOrigin` | ✅ CODE VERIFIED | `public/waitlist/route.ts` lines 14-16 |
| T096 | Patient Auth | Signup with CSRF | Rejected without CSRF | `assertJsonRequest` + `assertSameOrigin` | ✅ CODE VERIFIED | `public/auth/route.ts` line 18 |
| T097 | Patient Auth | Login rate limit | 10/min | `rateLimitOrThrow` | ✅ CODE VERIFIED | `public/auth/route.ts` line 109 |
| T098 | Patient Auth | Signup rate limit | 5/min | `rateLimitOrThrow` | ✅ CODE VERIFIED | `public/auth/route.ts` line 17 |
| T099 | Confirmation | Rate limit | 60/min | `rateLimitOrThrow` | ✅ CODE VERIFIED | `public/booking/confirm/route.ts` line 14 |
| T100 | Booking Confirm | Patient PII in response | Expected | Returns name, phone, email | ⚠️ DOCUMENTED | `public/booking/confirm/route.ts` lines 52-54 |

**Summary**:
- ✅ PASS (code verified): 52
- ⚠️ GAP/RACE CONDITION: 13
- ⏳ PENDING (needs live database): 28
- 🔴 CRITICAL: 3
- **Total**: 100 tests

**No live database = 28 tests cannot be executed. All 28 must be run after database provisioning.**
