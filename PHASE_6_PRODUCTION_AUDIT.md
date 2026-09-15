# Phase 6 — SaaS Platform & Revenue Engine: Production Audit

**Audit date:** 2026-08-01
**Scope:** `supabase/migrations/00019_billing_saas.sql` · `apps/web` billing surface (`lib/billing`, API routes, subscription/support pages) · `packages/payments` · `packages/shared` billing types · `apps/admin` (10 feature areas + staff auth).
**Result: READY FOR PHASE 7** (local gates) — **NOT deployable to production revenue** until the staging gate below is executed.

---

## 1. Correctness

| Area | Status | Notes |
|---|---|---|
| Lifecycle transitions | ✅ | Single source of truth `ALLOWED_TRANSITIONS` + `assertValidTransition`; webhook, staff, and manual paths all route through it; terminal states can only reactivate to `active` |
| Billing periods | ✅ | Calendar-aware, month-end clamped (`Jan 31 → Feb 28`, not Mar 3); fix verified by test |
| Proration | ✅ | Credit/prorated-new/net-due; downgrades produce negative net due (credit carried forward); `roundMoney` epsilon-safe |
| Invoice math | ✅ | Discount applied before tax; tax rate 15% platform default; totals stored denormalized on the invoice row |
| Invoice numbering | ✅ | `INV-YYYY-######` sequential per year, retry-once on unique conflict |
| Payment flow | ✅ | Portal POST → pending invoice → provider checkout or credit-pay when provider is `none`; `paid_via` records the path |
| Webhooks | ✅ | Raw body preserved, per-provider HMAC verified (Stripe v1, Paymob SHA-512 concat, Tap base64, MyFatoorah header), idempotent handling, `billing_events` written for every event |
| Usage counters | ✅ | SECURITY DEFINER RPC (`increment_usage_counter`) with `UNIQUE (clinic_id, counter_type, period_start)` — race-safe increments |
| Quota enforcement | ✅ | Ground-truth `countRows` for doctors/receptionists/patients; storage enforced on upload size; communication channels counter-gated; 403 `QUOTA_EXCEEDED` |
| MRR/ARR | ✅ | Active + past_due + paused counted (still billing); yearly = price_yearly/12; unknown plans excluded; unit-tested |
| i18n | ✅ | All `billing.*`/`support.*` keys present in both `en.json` and `ar.json` |
| Stale plan prices | ⚠️ | MRR uses plan price at computation time, not the price locked at invoice time; acceptable at this stage, revisit with price history (Phase 7) |

## 2. Security

| Check | Status | Notes |
|---|---|---|
| RLS tenant isolation | ✅ | All 00019 tables tenant-scoped; platform staff escape only via `is_platform_staff()` |
| `subscription_plans` | ✅ | Previously **unprotected** — now read-all + staff-only writes (fixed during this phase) |
| Cross-tenant staff access | ✅ | Staff policies added for `subscriptions`/`invoices`/`credit_notes`/`payment_attempts`/`usage_counters` (staff without a clinic membership could not operate before) |
| Admin gate | ✅ | `requireAdmin()` on every `/api/admin/*` route + middleware redirect; roles `super_admin`/`support` only |
| Impersonation | ✅ | `impersonation_sessions` staff-only + `data_access_logs` entries (`IMPERSONATE_START/END`, classification `sensitive`) + `platform_events`; sessions never exposed to tenants |
| Webhook auth | ✅ | HMAC verification before any state change; unknown providers rejected |
| Credentials | ✅ | Provider keys live in env vars only; `payment_provider_accounts.config` stores no secrets |
| Audit | ✅ | `billing_events` immutable trail for every financial action incl. staff actions (actor in payload); `platform_events` for admin/system actions |
| Financial immutability | ⚠️ | `billing_events` is app-enforced append-only (no DB trigger preventing UPDATE/DELETE by super_admin). Add an UPDATE/DELETE-denying trigger or revoke UPDATE on the table for the service role in the staging pass |
| RPC exposure | ⚠️ | `increment_usage_counter` is SECURITY DEFINER — verify `REVOKE EXECUTE FROM PUBLIC` (only authenticated/service) and its `search_path` hardening during staging application |

## 3. Performance

| Metric | Status | Notes |
|---|---|---|
| Invoice/plan queries | ✅ | Indexed (`invoice_number`, `billing_events` clinic/subscription/status, usage counters unique, impersonation admin lookup) |
| Overview aggregates | ⚠️ | Admin overview computes MRR/series in JS from last-183-days invoices + subscriptions; fine < ~10k rows — move to materialized views for scale |
| Usage page | ⚠️ | Limits 500 rows / 90-day window; plan join per counter — acceptable now |
| PDF generation | ✅ | `pdf-lib` on demand, one document per invoice; no batch jobs yet |
| Webhooks | ✅ | Stateless verification + targeted updates; no heavy work in the webhook path |

## 4. Availability & Operations

| Item | Status | Notes |
|---|---|---|
| Provider failure isolation | ✅ | Provider abstraction (`@cos/payments`) + `none` fallback; checkout failures return clean errors, invoices stay `pending` |
| Recovery | ✅ | Every invoice recoverable: mark-paid/failed/void/refund paths + credit notes; billing events give a full replay trail |
| Staff visibility | ✅ | Admin panels for payments, attempts, billing events, system status, platform events |
| Secret rotation | ✅ | Env-driven config; `getActivePaymentProvider` picks up changes on redeploy; `platform_events` logs rotations (Phase 7: key-rotation tooling) |
| Maintenance mode | ✅ | `system_status` component rows staff-writable; web enforcement of maintenance windows is a Phase 7 hook |

## 5. Compliance & Data

| Item | Status | Notes |
|---|---|---|
| Data minimization | ✅ | No card data touched by COS (provider-hosted checkout); invoices store amounts only |
| Auditable financials | ✅ | Invoices ↔ payment_attempts ↔ billing_events ↔ credit_notes all reference-linked |
| Timezones | ✅ | All timestamps UTC; display localized |

## 6. The Standing Gate — NOT READY FOR PRODUCTION REVENUE

This is the same gate carried from Phase 5. Phase 6 cannot be declared production-ready until executed against a live Supabase project:

| Step | Why |
|---|---|
| Apply `00018` then `00019` via `supabase db push`/migration CI | Runtime verification of enum casts, DO-block ADD VALUE, trigger functions, RLS policies |
| Verify RLS with real users (tenant vs staff vs anon) | Policies changed materially this phase (platform staff + plan protection) |
| Execute `increment_usage_counter` under anon/user/authenticated/service roles | SECURITY DEFINER + search_path hardening |
| Smoke-test webhook flow with live provider test keys (Stripe/MyFatoorah/Paymob/Tap) | HMAC verification + `markInvoicePaid` period advancement end-to-end |
| Smoke-test admin impersonation + `data_access_logs` writes | Audit trail completeness |
| Record load baselines for overview/usage endpoints | Scale decision for materialized views |

**Until then: local gates green (build 3/3, typecheck 6/6, lint 0 errors, tests 388/388) → READY FOR PHASE 7 development; do not enable live payment providers in production.**
