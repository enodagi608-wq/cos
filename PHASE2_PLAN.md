# PHASE 2 - PLAN

**Date:** 2026-10-17
**Project:** COS - Clinic Operating System

## 2.1 Target Architecture

The architecture is already established:
- Frontend: Next.js 15, React 19, TypeScript, Tailwind CSS v4, next-intl, TanStack Query
- Backend: Supabase (PostgreSQL, Auth, Storage, RLS, Edge Functions) + Next.js API routes
- Multi-tenant: Per clinic_id isolation with RLS + application checks

Key principles:
- Server-side enforcement for all security, permissions, billing
- Never trust client-sent clinic_id or plan data
- RLS as defense-in-depth, not the only control
- Atomic operations where limits are enforced (race-safe)
- Deny-by-default on all endpoints

## 2.2 Database Schema Changes

### Critical changes needed:

1. **Subscription Plans** (expand from current limited model)
   - Current: max_doctors, max_patients, some monthly_* counters
   - Need to add: max_staff_users, max_branches, max_appointments_per_month, max_sms_per_month, max_api_calls, max_custom_roles, max_storage_gb (or keep bytes), feature flags array/jsonb
   - Also track patients_per_month limits separately from total

2. **Usage counters** (enhance)
   - Track by clinic_id, period (billing month)
   - Include appointments_per_month, api_requests_per_month
   - Reset on billing cycle

3. **Role/Permission model** (support custom roles)
   - Add clinic_roles table for custom roles per clinic (if not exists) with clinic_id
   - Add clinic_role_permissions for overrides
   - Track permission matrix

4. **Subscription lifecycle tables** (if needed)
   - grace_period handling, trial abuse prevention, entitlements cache

## 2.3 Permission Matrix

Default roles (server-enforced):
- super_admin (platform) - full platform access
- support - limited platform support
- owner - full clinic access (can manage billing, users, roles)
- manager - clinic management
- receptionist - appointments, patients, check-in (no medical notes)
- doctor - own patients/appointments, own notes; restricted by default
- nurse - limited clinical access
- pharmacist/lab technician/radiology - module-specific (if added)
- accountant/billing - billing only
- patient (portal) - own data only

**Enforcement:** UI (hide), API (403), DB (RLS) - API is source of truth.

## 2.4 Plan/Limits Matrix

Plans (data-driven, editable by Super Admin):
- free/limited: 1 doctor, 2 staff, ~50 patients/month, 1 branch, basic
- starter: up to 3 doctors, 5 staff, ~300 patients/month, 1 branch
- professional: up to 10 doctors, 25 staff, ~2000 patients/month, 3 branches, more features
- ultimate/enterprise: high/unlimited with all features

Limits enforced server-side on: create doctor, invite staff, create patient, book appointment, upload file (storage), send SMS/email/WhatsApp, API calls, add branch, create custom role.

## 2.5 Plan of Implementation (Priority Order)

### P0 - Critical Fixes (Do First)
1. Fix typecheck errors - create missing Textarea component, fix import/export mismatches
2. Fix edit pages (doctors, patients) - ensure components export correctly
3. Clean up unused imports

### P1 - Auth & Onboarding
1. Add forgot password API + UI (marketing + web)
2. Add reset password API + UI
3. Make marketing auth pages functional (connect to actual auth)
4. Add email verification flow if needed

### P2 - Plan Limits & Enforcement (Core Business Logic)
1. Expand subscription_plans schema with full limit fields
2. Create migration to add missing columns
3. Update PlanQuotas types and DEFAULT_PLAN_QUOTAS
4. Enhance quota enforcement to cover all actions
5. Add race-safe counters (atomic transactions)
6. Add usage meters UI

### P3 - RBAC & Permissions (Full Matrix)
1. Extend role permissions to match full required matrix
2. Add support for custom roles per clinic (if missing in schema)
3. Add permission matrix UI for owners
4. Add effective permissions viewer
5. Enforce permissions in all API routes

### P4 - Subscription Lifecycle & Upgrade UX
1. Add upgrade modal/banner when quotas exceeded
2. Ensure Ultimate plan never shows upgrade prompts
3. Add downgrade handling with usage checks
4. Improve subscription status handling

### P5 - Verify & Test
1. Add tests for limit enforcement (concurrent, race conditions)
2. Add cross-tenant isolation tests
3. Add permission tests
4. Run all tests and fix issues

## 2.6 Assumptions
- Supabase Auth is the auth provider; we build on top
- RLS exists but we add defense-in-depth in app layer
- Existing quota infrastructure (enforceQuota/trackUsage) is the pattern to extend
- Tests are vitest; add integration tests as needed
- Keep changes backward-compatible where possible

## 2.7 Risks
- Typecheck errors must be fixed before other changes can be validated
- Schema changes require migrations; must not drop existing data
- Quota enforcement changes could break existing behavior - need careful testing
