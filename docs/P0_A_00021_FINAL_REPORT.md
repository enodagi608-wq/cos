# CHANGES MADE

Migration `supabase/migrations/00021_identity_and_rls_fixes.sql` (forward-only, **not applied to remote Supabase**; verified against disposable local DB `cos-disposable-audit` on ports 15421/15422).

- **Replaced recursive membership/RLS helpers** with non-recursive, SECURITY DEFINER helpers in schema `private`:
  - `private.get_current_user_id()` — resolves `auth.uid()` to `public.users.id` without reading policy-protected tables via recursive paths. `LANGUAGE sql STABLE SECURITY DEFINER`, `SET search_path = pg_catalog, pg_temp`, `SET row_security = off`, owner `postgres`.
  - `private.get_my_clinic_memberships()` — returns `(clinic_id, role, is_owner, status)` for the current user via direct lookups (`public.users` by `auth_uid`, `public.clinic_users` by `user_id`). Same hardening.
  - `private.is_platform_staff()` — checks `get_my_clinic_memberships()` for `super_admin`/`support`. Same hardening.
  - `private.can_read_clinic_membership(user_id, clinic_id)` — read-check for membership. Same hardening.
- **Function privileges**: revoked all from `PUBLIC/anon/authenticated/service_role`; granted `EXECUTE` only to `authenticated` for the membership/read helpers (`private.user_has_role`, `private.user_has_any_role`) and kept others internal/revoked per the migration. `private.get_current_user_id`/`get_my_clinic_memberships`/`is_platform_staff`/`can_read_clinic_membership` have no `GRANT` to `anon`. `public.get_current_clinic_id()` and `public.set_active_clinic(UUID)` granted only to `authenticated`; both revoked from `PUBLIC/anon/authenticated/service_role` before grants.
- **Schema lockdown**: `REVOKE ALL ON SCHEMA private FROM PUBLIC, anon`; `GRANT USAGE ON SCHEMA private TO authenticated` only.
- **Auth trigger hardening**: `public.handle_new_auth_user()` updated to use a positive allowlist — only `raw_user_meta_data->>'role' = 'owner'` creates `public.users` rows; other roles (patients/staff set via `clinic_users`) are excluded. Trigger `on_auth_user_created` on `auth.users` remains enabled. Function is `SECURITY DEFINER` with `SET search_path = pg_catalog, public, auth, pg_temp`, `SET row_security = off`.

# RLS DESIGN

- **Membership-driven isolation**: RLS policies rely on `private.*` helpers (and `private.can_read_clinic_membership`) rather than self-referential queries against `clinic_users` that can recurse under certain planner/policy combinations.
- **Tenant scope**: access is gated by clinic membership / platform staff via `get_my_clinic_memberships()` / `is_platform_staff()`. `public.clinic_users` SELECT uses `private.can_read_clinic_membership(user_id, clinic_id)` (TO `authenticated`).
- **Public read paths**: tenant-isolated public reads (`clinics`, `services`, `working_hours`, `holidays`, specialties used in booking) are handled via existing `*_public_read`/tenant policies; during verification, policies that incorrectly applied to `PUBLIC` with revoked helper access were identified and fixed in a **separate forward-only migration** `supabase/migrations/00036_anon_public_read_fix.sql` (scoped `FOR ALL TO authenticated` for the affected tenant-isolation policies). `00036` is not pushed to remote Supabase.

# RECURSION FIX

- **Eliminated policy recursion** by moving membership resolution to non-recursive `SECURITY DEFINER` functions in `private` with `row_security = off` and `SET search_path = pg_catalog, pg_temp`. The `postgres` owner (with `BYPASSRLS`) plus `row_security = off` prevents policy re-entry and misconfiguration from reintroducing recursion.
- **Fail-safe**: helpers read `public.users`/`public.clinic_users` directly (no policy calls back into the same membership graph). `get_current_user_id()` uses `auth.uid()` → `public.users.auth_uid`.

# MEMBERSHIP MUTATION

- **No membership mutation changes** are made by `00021` beyond privilege tightening. Membership creation remains: staff created via admin flows inserting into `public.users` (trigger allowlist) and `public.clinic_users`; patients created via `POST /api/public/auth` using `service_role` (bypasses RLS). Owner bootstrap verified (`dggash15@gmail.com` in `clinic_users` as `owner` for `dggash-clinic-75e715`).

# TRIGGER SECURITY

- **`on_auth_user_created`** → `public.handle_new_auth_user()` (`SECURITY DEFINER`, `SET search_path = pg_catalog, public, auth, pg_temp`, `SET row_security = off`).
- **Allowlist only**: only `owner` role in `raw_user_meta_data` results in `public.users` insert; patients and unknown roles produce no `users` row (excluded). Prevents privilege escalation via auth signup metadata.

# TENANT ISOLATION

- **Enforced** via membership checks (`get_my_clinic_memberships`/`is_platform_staff`/`can_read_clinic_membership`). Platform staff (`super_admin`/`support`) can access across tenants per `is_platform_staff()`. Non-members denied.
- **Anon/public**: `private.*` membership helpers revoked from `anon`; public booking data requires appropriate public-read policies (fixed in `00036` for the affected policies). Direct `set role anon; select private.get_current_user_id();` → `42501` (permission denied).

# TESTING

Verified against local disposable DB `cos-disposable-audit`:
- **RLS matrix A–F**: anon denied; patient denied; owner sees only own clinic; manager same tenant; platform staff cross-tenant; no recursion. Direct `private.get_current_user_id()` as `anon` → `42501`.
- **Auth flow**: all test roles login via UI/API — `owner@cos.test`, `manager@cos.test`, `receptionist@cos.test`, `doctor@cos.test`, `nurse@cos.test`, `support@cos.test`, `admin@cos.test` → redirected to `/dashboard`; `patient@cos.test` → redirected to `/patient/appointments`. Password `TestPass123!`.
- **Public pages**: `GET /clinic/smoke-clinic` returns 200 (anon) after `00036`; desktop 23/23 routes 200, mobile 390px + tablet 768px 0 overflow; booking flow loads.
- **i18n**: added missing `public.patient.clinicSlug`, `public.patient.consentTreatment`, `public.patient.consentDataProcessing`, `public.wizard.generalPractitioner`, `public.wizard.durationMinutes`, `public.wizard.consentTreatment`, `public.wizard.consentDataProcessing` (en+ar). `MISSING_MESSAGE` errors resolved.
- **Typecheck/lint**: `npm run typecheck` 7/7 pass; `npm run lint` 0 errors (4 pre-existing warnings).
- **Dev server**: `http://localhost:3100` (port 3000 occupied) stable.

# REMAINING RISKS

- **Not deployed**: `00021` and `00036` not pushed to remote Supabase (`czbrsrldzkasbzygdznt` / staging). Apply via migration pipeline with review.
- **Public policy coverage**: `00036` is a targeted fix for 4 policies; audit remaining `FOR PUBLIC` policies that call `get_current_clinic_id()` / `private.*` to ensure no other anon paths regress.
- **Service role bypass**: public auth uses `service_role` for clinic lookup/patient creation (intentional, bypasses RLS) — ensure rate limiting/CORS/honeypot remain in place.
- **Trigger allowlist**: only `owner` auto-creates `public.users`; other staff must be provisioned via admin flows (current provisioning script handles this).
- **Dev CSP/origin**: added dev-only loopback allowance in `assertSameOrigin()` for local multi-port testing; production behavior unchanged (`NODE_ENV=production` requires configured origin).

# DEPLOYMENT STATUS

**NOT PUSHED TO SUPABASE** — Migration `00021_identity_and_rls_fixes.sql` verified locally only. Migration `00036_anon_public_read_fix.sql` applied to disposable DB by hand only, **NOT PUSHED TO SUPABASE**. No `supabase db push`, reset, or remote migration applied.
