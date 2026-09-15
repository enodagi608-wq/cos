# Phase 6 — SaaS Platform & Revenue Engine: Completion Report

## Summary

Phase 6 delivers the full revenue infrastructure for COS: a production billing schema (migration `00019`), a payment-provider abstraction (`@cos/payments`) that never couples the platform to a single gateway, the complete web billing surface (subscription lifecycle, invoices with PDF downloads, billing portal, support tickets, quota enforcement + usage counters wired into every growth surface), and a full SaaS admin panel (`apps/admin`) covering MRR/ARR overview, subscription management, clinics, plan CRUD, usage, support queue, announcements, feature flags, payments, system status, and fully audited impersonation.

**Verdict: READY FOR PHASE 7** (local gates). All local verification passes: builds 3/3 apps, typecheck 6/6 packages+apps, lint 0 errors, tests 388/388 (381 web + 7 admin). The standing gate carried from Phase 5 remains: applying migrations `00018` + `00019` and exercising RLS/triggers/webhooks against a live Supabase project requires CI/staging credentials — detailed in the Production Audit.

---

## Module Inventory

### Module 1: Billing Schema (Migration `00019_billing_saas.sql`)
- **Subscription lifecycle**: `subscription_status` extended via DO-block with `past_due`, `suspended`, `paused`; lifecycle columns on `subscriptions` (`provider`, `provider_customer_id`, `provider_subscription_id`, `billing_interval`, `paused_at`/`pause_reason`/`resume_at`, `cancel_reason`, `last_payment_at`, `next_payment_at`, `deleted_at`)
- **Plan quotas**: `max_receptionists`, `max_services`, `max_branches`, `max_storage_mb`, `monthly_whatsapp/sms/emails/ai_credits`, `api_access`, `priority_support`, `is_public`, `updated_at` on `subscription_plans`; per-plan quota seeds
- **Invoices**: `invoice_number` (unique), `plan_id`, `billing_interval`, `items` JSONB, `subtotal`/`tax_amount`/`discount_amount`, `due_at`/`failed_at`/`refunded_at`/`refund_amount`, `pdf_url`, `provider_invoice_id`/`provider_payment_id`, `payment_method`, `paid_via`, `note`, `deleted_at`; status `TEXT → invoice_status` enum cast with mapping
- **New tables**: `credit_notes`, `billing_events` (immutable audit trail), `payment_attempts`, `usage_counters` (`UNIQUE (clinic_id, counter_type, period_start)`), `feature_flags` (rollout 0–100%), `announcements` (AR+EN fields), `support_tickets` + `support_ticket_messages`, `impersonation_sessions`, `system_status`, `platform_events`, `payment_provider_accounts` (credentials stay in env vars)
- **Helpers**: `is_platform_staff()` (super_admin/support), `increment_usage_counter()` SECURITY DEFINER RPC, `set_updated_at()` trigger; indexes + updated_at triggers; seed data for quotas, flags, `none` provider account, `platform` component
- **RLS hardening added during verification**: `subscription_plans` (was unprotected — read-all, staff-only writes), platform-staff policies on `subscriptions`, `invoices`, `credit_notes`, `payment_attempts`, `usage_counters` so staff without a clinic membership can operate cross-tenant

### Module 2: Shared Types & Constants
- `packages/shared/src/types/subscription.ts` — 8-value `SubscriptionStatus`, `BillingInterval`, `PaymentProvider`, `CancelReason`, `PlanQuotas`, extended `SubscriptionPlan`/`Subscription` (+`SubscriptionWithPlan`)
- `packages/shared/src/types/billing.ts` — invoice/credit-note/payment-attempt/usage-counter/feature-flag/announcement/support-ticket/impersonation/system-status/platform-event/provider-account types
- `packages/shared/src/constants/billing.ts` — `DEFAULT_PLAN_QUOTAS` per plan code, `USAGE_COUNTER_TYPES/LABELS`, `BILLING_EVENT_TYPES`, `DEFAULT_TAX_RATE` (15%), `DEFAULT_CURRENCY` (USD)

### Module 3: `@cos/payments` — Provider Abstraction
- `IPaymentProvider` interface (createCustomer/createCheckout/getSubscription/updateSubscription/cancelSubscription/refundPayment/verifyWebhook/isConfigured)
- Providers: **Stripe** (v1 API, HMAC v1 header), **MyFatoorah** (sandbox/live, RecurringModel), **Paymob** (auth token + payment keys + HMAC-SHA512 field-concat), **Tap** (charges, `x-webhook-signature` base64), **None** (manual/manual-payoff)
- WebCrypto-only crypto helpers (`hmacHex`, `hmacBase64`, `timingSafeEqualHex/Base64`, `readHeader`) — edge-safe, no Node APIs
- `createPaymentProvider()` factory + `isPaymentProviderConfigured()`; typechecks clean, unit-tested from the web test suite

### Module 4: Web Billing Engine (`apps/web/src/lib/billing/`)
- `engine.ts` — pure lifecycle math: `ALLOWED_TRANSITIONS`/`assertValidTransition` (webhook + admin + manual paths all route through it), calendar-aware `computePeriodDates` (**month-end clamped — fixes Jan 31 → Mar 3 overflow**), `remainingPeriodFraction`, `computeProration`, `resolveSubscriptionStatus` (trial expiry → past_due → grace → suspended; auto pause-resume), `previewRenewal`
- `quota.ts` — `planQuotaFor` (explicit columns → per-code defaults → unlimited), `checkQuota`/`canAdd`, `buildUsageMeters`
- `usage.ts` — `incrementUsage` (user client) / `incrementUsageService` (service client) via SECURITY DEFINER RPC, `getMonthlyUsage`
- `invoices.ts` — `computeInvoiceTotals` (discount-then-tax), `formatInvoiceNumber` (`INV-2026-000123`), `buildPlanItems`, `nextInvoiceNumber`, `createInvoice` (numbering retry on unique conflict), `markInvoicePaid` (period advancement now uses clamped `computePeriodDates`), `markInvoiceFailed`, `voidInvoice`, `refundInvoice` (+credit note), `issueCreditNote`
- `pdf.ts` — `buildInvoicePdf` (A4, pdf-lib), `subscriptions.ts` — trial→starter creation, change-plan with proration + paid-by-credit when provider is `none`, cancel/resume/pause with `assertValidTransition`, `config.ts` — env-driven provider selection (`stripe → myfatoorah → paymob → tap → none`) + webhook URL builder, `observability.ts` — `logBillingEvent`/`logPlatformEvent` (service-client writes, never block flows)
- `enforce.ts` — `QuotaExceededError`, ground-truth `countRows` for doctors/receptionists/patients, `enforceQuota`, `trackUsage`
- `validators/billing.ts` — change-plan, cancel (reason enum + at_period_end), pause (datetime resume), support ticket create/reply/status, refund, credit-note

### Module 5: Web API Routes
- `api/subscription` — GET (subscription + plan + usage meters + payment state), POST (change plan w/ proration + invoice + credit-pay for `none`)
- `api/subscription/cancel|resume|pause` — validated transitions, `billing_events` logged
- `api/subscription/billing-portal` — POST creates pending invoice; provider checkout (via `@cos/payments`) or manual credit-pay when provider is `none`
- `api/invoices` (paged, status-filtered) + `api/invoices/[invoiceId]/download` (PDF)
- `api/support/tickets` + `[ticketId]` — create/reply/status with `sender_type` clinic/staff
- `api/webhooks/payments` — raw-body HMAC verification per provider (edge-compatible), idempotent mapping to `markInvoicePaid`/`markInvoiceFailed`/`refundInvoice`/`transitionSubscription`, every event recorded in `billing_events`

### Module 6: Quota Enforcement & Usage Tracking
- Wired into every growth surface: **doctors**, **patients** (403 `QUOTA_EXCEEDED`), **uploads** (storage bytes), **communication send/reminders** (whatsapp/sms/email counters), **appointments** (activity counter)

### Module 7: Web Pages + i18n
- `(dashboard)/subscription` — plan card + status, usage meters, plan grid with change, invoice history + PDF download, cancel modal (reasons + at_period_end), pause/resume
- `(dashboard)/support` — ticket list, thread, reply, create
- `messages/en.json` + `ar.json` — `billing.*` and `support.*` namespaces

### Module 8: SaaS Admin Panel (`apps/admin`)
- **Foundation**: staff-gated middleware, login, server/browser supabase clients, `requireAdmin()` (super_admin/support), dark UI kit (Button/Card/Badge/Field/Modal/StatCard/PageHeader), React Query, vitest setup
- **Overview**: MRR/ARR, collected-this-month, active/trial/past-due counts, churn, renewals + expiring trials next 7 days, 6-month revenue area chart, recent platform events
- **Subscriptions**: filters + search, pause/cancel/reactivate/change-plan with staff transition map (`STAFF_ALLOWED_TRANSITIONS`), every action logged to `billing_events` with actor
- **Clinics**: searchable tenant list with subscription state
- **Plans**: full CRUD + quota editing; delete blocked while in use (409); RLS-gated writes
- **Usage**: per-clinic/per-type/per-window counters with quota progress bars (plan-joined quotas, storage in bytes)
- **Support**: cross-tenant ticket queue, status transitions, staff replies (`sender_type: 'staff'`)
- **Announcements**: AR+EN CRUD with severity + window
- **Feature flags**: toggle + rollout percentage
- **Payments**: provider accounts (credentials never in DB), payment attempts, `billing_events` audit trail
- **System**: component status + maintenance windows (writes `platform_events`), impersonation start/end with `impersonation_sessions` + `data_access_logs` (`IMPERSONATE_START/END`, `classification: sensitive`) + platform event, platform events log
- Routes under `/api/admin/*` all enforce `requireAdmin()`

### Module 9: Tests
- Web: `billing/engine` (transitions, periods incl. month-end clamping, proration, status resolution, renewal preview), `billing/quota`, `billing/invoices` (totals/discounts/numbering), `billing/payments` (HMAC vectors, timing-safe compare, header parsing), `validators/billing` — **381/381 pass**
- Admin: `metrics` (MRR/ARR/active-status, revenue bucketing, currency/date formatting, `isWithinDays`) — **7/7 pass**
- Fixed two pre-existing broken mocks in `public/booking` + `public/waitlist` tests (insert-args array vs object)

### Cross-cutting fixes made during verification
- **Billing-correctness bug**: `computePeriodDates` month-end overflow (Jan 31 → Mar 3); now clamped to the target month's last day; `markInvoicePaid` period advancement routes through the same function
- **RLS gaps closed in 00019**: `subscription_plans` had no RLS (staff-only writes added); platform-staff cross-tenant policies for `subscriptions`/`invoices`/`credit_notes`/`payment_attempts`/`usage_counters`
- **Schema/code alignment**: `billing_events` gained `message` + `created_by`; `platform_events` gained `message`; admin support inserts use `body`/`sender_type`; usage reads use `quantity`; feature flags use `enabled`

---

## Verification Summary

| Gate | Result |
|---|---|
| `tsc --noEmit` (web, admin, shared, payments, communication, ai) | ✅ clean |
| ESLint (web + admin) | ✅ 0 errors (9 pre-existing warnings) |
| Vitest web | ✅ 381/381 |
| Vitest admin | ✅ 7/7 |
| `next build` web | ✅ |
| `next build` admin | ✅ |
| Migration SQL | 📋 review-complete; runtime application deferred to CI/staging (no local Docker/Supabase CLI) |

**Verdict: READY FOR PHASE 7** — with the single standing gate of applying `00018` + `00019` and exercising RLS/triggers/webhooks on a live Supabase project (see `PHASE_6_PRODUCTION_AUDIT.md`).
