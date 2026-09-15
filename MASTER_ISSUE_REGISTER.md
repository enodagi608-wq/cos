# COS Clinic Operating System — Master Issue Register

> **Audit Date:** 2026-09-09
> **Scope:** Full platform audit (web, admin, marketing, shared packages)
> **Total Issues:** 145
> **Legend:** `P0-CRITICAL` · `P1-HIGH` · `P2-MEDIUM` · `P3-LOW`
> **Complexity:** `S` (Small) · `M` (Medium) · `L` (Large) · `XL` (Extra Large)

---

## Table of Contents

1. [P0-CRITICAL](#p0critical)
2. [P1-HIGH](#p1high)
3. [P2-MEDIUM](#p2medium)
4. [P3-LOW](#p3low)

---

## P0-CRITICAL

| ID | Category | File | Line | Problem | Severity | Impact | Recommended Fix | Dependency | Estimated Complexity |
|----|----------|------|------|---------|----------|--------|-----------------|------------|----------------------|
| SEC-001 | SEC | apps/web/middleware.ts | N/A | Admin routes have NO authorization — any authenticated user can access admin panels, doctor dashboards, and reception interfaces. | P0-CRITICAL | Complete bypass of access control; unauthorized users can view sensitive patient data, billing info, and administrative functions. | Implement role-based middleware that checks user.role before allowing access to /admin, /doctor, /reception routes. Validate against Supabase roles table. | AUTH-001, RBAC-001 | XL |
| SEC-002 | SEC | apps/web/layout.tsx | N/A | No Content-Security-Policy (CSP) headers configured anywhere in the application. | P0-CRITICAL | Vulnerable to XSS attacks, data exfiltration, and inline script injection. No control over resource loading origins. | Add CSP headers via Next.js headers() in layout or middleware. Define strict directives for script, style, img, connect origins. | DEPLOY-001 | M |
| SEC-003 | SEC | apps/web/middleware.ts | N/A | No security headers (HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy) set on any response. | P0-CRITICAL | Susceptible to clickjacking, MIME-type sniffing, and information leakage via Referer header. | Configure middleware to set all critical security headers: Strict-Transport-Security, X-Frame-Options: DENY, X-Content-Type-Options: nosniff. | DEPLOY-001 | S |
| AUTH-001 | AUTH | apps/web/app/admin/login/page.tsx | N/A | Admin login has no role check — any authenticated user can log into the admin panel regardless of role. | P0-CRITICAL | Non-admin users gain full administrative access, leading to data tampering, patient record access, and financial data exposure. | Add server-side role verification after authentication. Redirect non-admin users to their respective dashboard. | SEC-001, RLS-012 | L |
| RLS-001 | RLS | supabase/migrations/ | N/A | No RLS policy testing exists. All RLS policies are unverified. | P0-CRITICAL | RLS policies may be silently failing, allowing cross-tenant data access or blocking valid operations. | Create comprehensive test suite for all RLS policies across all tables. Test as each role. | TEST-001, RBAC-002 | XL |
| CONC-001 | SCHED | apps/web/lib/scheduling/engine.ts | N/A | No concurrent booking test — double-booking scenarios not validated under concurrent load. | P0-CRITICAL | Multiple patients can book the same slot simultaneously, causing scheduling conflicts. | Implement concurrent booking tests using database transactions with SELECT FOR UPDATE. | SCHED-002, BOOK-002 | XL |
| BOOK-001 | API | apps/web/app/api/bookings/route.ts | N/A | idempotencyKey parameter is accepted but never used in booking API. | P0-CRITICAL | Patients may be double-charged and double-booked when network retries occur. | Implement idempotency key storage in database. Check for existing key before processing. | CONC-001, BILL-001 | L |
| BILL-001 | BILL | apps/web/lib/billing/provider.ts | N/A | No production payment provider credentials configured. | P0-CRITICAL | No payments can be processed. Revenue stream is completely broken. | Configure Stripe production API keys via environment variables. Set up webhook endpoints. | DEPLOY-006, BILL-002 | XL |
| COMM-001 | COMM | apps/web/lib/communication/ | N/A | No production credentials configured for ANY communication channel. | P0-CRITICAL | Clinic cannot notify patients of appointments, test results, or emergencies. | Set up Meta WhatsApp API credentials, SMTP/email service credentials, and SMS gateway credentials. | DEPLOY-006, COMM-002 | XL |
| ADMIN-001 | AUTH | apps/admin/ | N/A | NO role-based access control on admin routes. | P0-CRITICAL | Unauthorized personnel can modify system settings, view all tenant data, manage users. | Implement middleware that validates user.role === 'super_admin' or 'admin' before rendering admin pages. | AUTH-001, SEC-001 | L |
| ADMIN-002 | I18N | apps/admin/ | N/A | NO Arabic/RTL support in admin panel. | P0-CRITICAL | Clinics serving Arabic-speaking populations cannot use the admin panel. | Implement full RTL support with dir='rtl' and CSS logical properties. Add Arabic translation files. | RTL-001, I18N-002 | XL |
| ADMIN-003 | I18N | apps/admin/ | N/A | ALL admin strings are hardcoded in English. | P0-CRITICAL | Cannot localize admin interface. Blocks all internationalization efforts. | Extract all strings to translation files. Integrate next-intl framework. | ADMIN-002, I18N-001 | L |
| ADMIN-004 | AUTH | apps/admin/ | N/A | Login redirects to / without authorization check. | P0-CRITICAL | Unauthorized access to admin functionality. | Implement redirect middleware that checks session and role before allowing access to /admin. | AUTH-001, ADMIN-001 | M |
| MT-004 | DB | apps/admin/ | N/A | Admin panel has no tenant isolation. | P0-CRITICAL | Complete data leakage across all clinics/tenants. | Implement tenant isolation middleware. Scope all queries by clinic_id. | RLS-001, MT-001 | XL |
| RTL-001 | RTL | apps/web/layout.tsx | N/A | No dir='rtl' attribute applied to HTML element. | P0-CRITICAL | Arabic content renders incorrectly. UI is completely unusable for RTL language users. | Detect locale and apply dir='rtl' to html element dynamically. | RTL-002, I18N-001 | S |
| RTL-002 | RTL | apps/web/components/ui/sidebar.tsx | N/A | Sidebar is not RTL-aware. | P0-CRITICAL | Sidebar overlaps content in RTL mode. Navigation items are misaligned. | Use CSS logical properties. Add conditional dir prop. Mirror sidebar icon positions. | RTL-001, RESP-002 | M |
| RTL-003 | RTL | apps/admin/ | N/A | Admin panel is completely missing RTL support. | P0-CRITICAL | Admin panel is unusable for Arabic-speaking clinic administrators. | Apply RTL-aware CSS throughout admin panel. Mirror all layouts, tables, forms, and navigation. | ADMIN-002, RTL-001 | XL |
| DB-001 | DB | supabase/migrations/ | N/A | whatsapp_config table is referenced in code but may not exist. | P0-CRITICAL | Communication module crashes when trying to query whatsapp_config. | Verify table exists with proper schema. Create migration if missing. Add RLS policy. | COMM-003, RLS-011 | M |
| RLS-011 | RLS | supabase/migrations/ | N/A | whatsapp_config table has NO RLS policy. | P0-CRITICAL | Any user can modify WhatsApp configurations for any clinic. | Create RLS policy enforcing clinic isolation. Verify with tests. | DB-001, COMM-003 | M |
| RBAC-001 | AUTH | apps/shared/lib/roles.ts | N/A | Permissions in roles.ts NOT enforced at API level. | P0-CRITICAL | Role definitions are meaningless — any user can call any API endpoint. | Implement middleware that validates permissions before each API route. | AUTH-001, RBAC-002 | L |
| RBAC-002 | RLS | apps/shared/lib/roles.ts | N/A | Permissions in roles.ts NOT enforced at RLS level. | P0-CRITICAL | Database queries bypass role checks entirely. RLS policies are insufficient. | Integrate role-based RLS policies using Supabase auth.uid() and custom claims. | RBAC-001, RLS-001 | XL |
| TEST-001 | TEST | tests/ | N/A | No RLS policy tests exist. | P0-CRITICAL | Unauthorized data access may go undetected. RLS policies could have critical gaps. | Create test suite using Supabase test client. Test each policy as each role. | RLS-001, TEST-008 | XL |
| TEST-002 | TEST | tests/ | N/A | No E2E tests exist. | P0-CRITICAL | No confidence that the application works as a whole. | Implement Playwright or similar E2E framework. Test critical flows. | TEST-007, DEPLOY-003 | XL |
| TEST-007 | TEST | tests/ | N/A | No authentication flow tests. | P0-CRITICAL | Authentication bugs can lead to unauthorized access. | Test all auth flows: login, registration, logout, password reset, role switching. | AUTH-001, TEST-002 | L |
| DEPLOY-006 | DEPLOY | apps/web/ | N/A | No environment variables set for production. | P0-CRITICAL | Application will fail or behave unpredictably in production. | Create .env.production template. Document all required variables. | DEPLOY-005, BILL-001, COMM-001 | L |

---

## P1-HIGH

| ID | Category | File | Line | Problem | Severity | Impact | Recommended Fix | Dependency | Estimated Complexity |
|----|----------|------|------|---------|----------|--------|-----------------|------------|----------------------|
| SEC-004 | SEC | apps/web/app/api/webhooks/meta/route.ts | N/A | Meta WhatsApp webhook no signature verification. | P1-HIGH | Attackers can send fake webhook events, manipulate appointment data. | Verify X-Hub-Signature-256 header using webhook secret. | COMM-001, COMM-002 | M |
| SEC-005 | SEC | apps/web/lib/config.ts | N/A | NEXT_PUBLIC_ENABLE_DEMO_MODE could be enabled in production. | P1-HIGH | Production users could see demo data, book demo appointments. | Remove or disable demo mode flag in production builds. | DEPLOY-006 | S |
| SEC-006 | SEC | apps/web/app/api/ | N/A | No CSRF protection on public mutating endpoints. | P1-HIGH | Cross-site request forgery attacks can trigger unwanted actions. | Implement CSRF tokens for all mutating endpoints. | SEC-002 | M |
| SEC-008 | SEC | apps/web/app/api/auth/ | N/A | No rate limiting on auth endpoints. | P1-HIGH | Brute force attacks can guess passwords. Credential stuffing possible. | Implement rate limiting middleware on auth routes. | AUTH-001, SEC-008 | M |
| SCHED-001 | SCHED | apps/web/lib/scheduling/ | N/A | No integration testing of scheduling engine. | P1-HIGH | Scheduling engine may produce incorrect results in production. | Create integration tests with real database. | CONC-001, TEST-008 | L |
| SCHED-002 | SCHED | apps/web/lib/scheduling/engine.ts | N/A | No concurrency testing for double-booking. | P1-HIGH | Same slot can be booked by multiple patients simultaneously. | Implement concurrent transaction tests. | CONC-001, SCHED-001 | L |
| BOOK-002 | API | apps/web/app/api/bookings/route.ts | N/A | No duplicate submission prevention. | P1-HIGH | Patients may book the same appointment twice. | Implement debounce on submit button. Use idempotency keys. | BOOK-001, SCHED-002 | M |
| BOOK-008 | API | apps/web/app/api/bookings/route.ts | N/A | Booking wizard doesn't validate against RLS. | P1-HIGH | Cross-tenant booking creation violates multi-tenancy isolation. | Validate clinic_id from JWT/session against booking data. | RLS-001, BOOK-001 | M |
| COMM-002 | COMM | apps/web/app/api/webhooks/meta/route.ts | N/A | WhatsApp webhook no signature verification. | P1-HIGH | Fake webhook events can manipulate appointment schedules. | Same as SEC-004 — verify webhook signature. | SEC-004, COMM-001 | M |
| COMM-003 | COMM | apps/web/lib/communication/ | N/A | whatsapp_config table may not exist. | P1-HIGH | WhatsApp messaging feature is completely non-functional. | Verify table exists in latest migration. | DB-001, COMM-001 | M |
| COMM-004 | COMM | apps/web/lib/communication/whatsapp.ts | N/A | No opt-in/consent flow for WhatsApp messaging. | P1-HIGH | Violates privacy regulations (GDPR, HIPAA). | Implement consent collection during patient registration. | PRIV-003, COMM-001 | M |
| BILL-002 | BILL | apps/web/lib/billing/stripe.ts | N/A | No Stripe checkout integration. | P1-HIGH | Cannot process payments. Revenue stream is broken. | Integrate Stripe Checkout or Payment Intents. | BILL-001, DEPLOY-006 | XL |
| BILL-003 | BILL | apps/web/app/api/webhooks/stripe/route.ts | N/A | No webhook handling tested. | P1-HIGH | Payment confirmation may fail silently. | Implement and test webhook signature verification. | BILL-002, TEST-008 | L |
| BILL-007 | BILL | apps/web/lib/billing/ | N/A | No usage enforcement in production. | P1-HIGH | Users can exceed subscription limits without restriction. | Implement usage tracking and enforcement middleware. | BILL-001, BILL-002 | L |
| ADMIN-010 | UX | apps/admin/ | N/A | No admin responsive design. | P1-HIGH | Clinic administrators cannot manage operations from mobile devices. | Implement responsive layout using Tailwind breakpoints. | RESP-002, RTL-003 | L |
| ADMIN-005 | AUTH | apps/admin/middleware.ts | N/A | No requireAdmin middleware. | P1-HIGH | Admin routes are accessible to any authenticated user. | Create requireAdmin middleware that checks role. | AUTH-001, ADMIN-001 | M |
| MT-001 | DB | apps/admin/ | N/A | No multi-clinic UI switching. | P1-HIGH | Super-admin must log in/out to manage different clinics. | Add clinic switcher dropdown in admin header. | MT-002, MT-004 | M |
| MT-002 | DB | apps/admin/ | N/A | set_active_clinic has no UI. | P1-HIGH | No user-facing mechanism to switch clinics. | Create clinic switcher UI component. | MT-001, ADMIN-010 | M |
| MT-005 | TEST | tests/ | N/A | No testing of cross-tenant access. | P1-HIGH | Cross-tenant data leaks may exist undetected. | Create tests that authenticate as one clinic's user. | TEST-001, TEST-004 | L |
| RLS-002 | RLS | supabase/migrations/ | N/A | subscription_plans readable by ALL. | P1-HIGH | Pricing information exposed to all authenticated users. | Add RLS policy restricting SELECT to admin roles only. | RBAC-002, TEST-001 | S |
| RLS-013 | RLS | supabase/migrations/ | N/A | appointments_update_receptionist allows any appointment. | P1-HIGH | Receptionists can modify appointments across all clinics. | Add clinic_id check to policy. | RLS-001, RLS-015 | M |
| CONC-002 | SCHED | apps/web/lib/scheduling/engine.ts | N/A | No optimistic/pessimistic locking. | P1-HIGH | Race conditions cause double-bookings and inconsistent state. | Implement optimistic locking with version columns. | CONC-001, SCHED-002 | L |
| CONC-003 | SCHED | apps/web/lib/scheduling/ | N/A | No retry mechanism for constraint violations. | P1-HIGH | Legitimate bookings fail silently when concurrent access causes violations. | Implement retry logic with exponential backoff. | CONC-002, SCHED-001 | M |
| CHAT-001 | COMM | apps/web/lib/chat/ | N/A | No real-time chat implementation verified. | P1-HIGH | Doctor-patient communication channel is broken. | Verify real-time chat implementation using Supabase Realtime. | COMM-005, COMM-007 | XL |
| JOB-001 | SCHED | apps/web/lib/jobs/ | N/A | No cron/scheduler for automated jobs. | P1-HIGH | Critical automated operations don't run automatically. | Implement cron/scheduler system using Supabase Edge Functions. | SCHED-008, BILL-005 | XL |
| DEPLOY-001 | DEPLOY | apps/web/ | N/A | No Dockerfile. | P1-HIGH | Cannot be containerized or deployed via Docker. | Create Dockerfile with multi-stage build. | DEPLOY-002, DEPLOY-003 | M |
| DEPLOY-003 | DEPLOY | apps/web/ | N/A | No CI/CD pipeline. | P1-HIGH | Manual deployments are error-prone. No automated testing. | Set up GitHub Actions or similar CI/CD. | TEST-002, TEST-008 | XL |
| I18N-004 | I18N | apps/admin/ | N/A | Admin doesn't use next-intl. | P1-HIGH | Different i18n approach than marketing, causing code duplication. | Integrate next-intl into admin panel. | ADMIN-003, I18N-003 | L |
| RTL-006 | RTL | apps/web/components/ui/date-picker.tsx | N/A | Date picker not RTL-aware. | P1-HIGH | Arabic users cannot navigate dates correctly. | Use RTL-aware date picker library. | RTL-001, RTL-016 | M |
| RTL-007 | RTL | apps/web/components/ui/table.tsx | N/A | Tables not mirrored in RTL. | P1-HIGH | Tables display incorrectly in Arabic. | Use CSS logical properties for table layout. | RTL-001, RTL-023 | M |
| TEST-003 | TEST | tests/ | N/A | No security tests. | P1-HIGH | Security vulnerabilities may go undetected. | Implement security test suite with OWASP Top 10 test cases. | TEST-001, TEST-008 | XL |
| TEST-004 | TEST | tests/ | N/A | No multi-tenancy tests. | P1-HIGH | Multi-tenancy violations may exist. | Create comprehensive multi-tenancy test suite. | TEST-001, MT-005 | XL |
| TEST-008 | TEST | tests/ | N/A | No integration tests against real database. | P1-HIGH | Unit tests don't catch integration issues. | Set up test database using Supabase. | TEST-001, TEST-002, SCHED-001 | XL |
| PERF-005 | PERF | apps/web/lib/api/ | N/A | No caching strategy for API responses. | P1-HIGH | Unnecessary database load. Slow API response times. | Implement response caching using Redis or in-memory cache. | PERF-008, DEPLOY-005 | M |
| PERF-007 | PERF | apps/web/app/api/appointments/route.ts | N/A | No server-side pagination. | P1-HIGH | Large appointment lists cause slow page loads. | Implement cursor-based or offset pagination. | PERF-018, DB-003 | M |
| PERF-010 | PERF | apps/web/ | N/A | No React Server Components. | P1-HIGH | Larger bundle sizes increase load times. | Migrate data-fetching and static components to Server Components. | PERF-001, PERF-013 | L |

---

## P2-MEDIUM

| ID | Category | File | Line | Problem | Severity | Impact | Recommended Fix | Dependency | Estimated Complexity |
|----|----------|------|------|---------|----------|--------|-----------------|------------|----------------------|
| UX-007 | UX | apps/web/components/layout/Header.tsx | N/A | Header 'Admin' hardcoded. | P2-MEDIUM | English-only header for non-English locales. | Extract to translation file. Use useTranslations() hook. | ADMIN-003, I18N-005 | S |
| UX-009 | UX | apps/web/components/ | N/A | No confirmation dialogs for destructive actions. | P2-MEDIUM | Accidental data deletion. No safety net for critical operations. | Implement confirmation dialog component. | UX-005, ADMIN-011 | M |
| UX-016 | UX | apps/web/components/ui/theme-toggle.tsx | N/A | Sun button does nothing (dark mode). | P2-MEDIUM | Feature appears broken to users. | Implement dark mode toggle using next-themes. | UX-006, RESP-003 | M |
| RESP-001 | RESP | apps/web/components/layout/Sidebar.tsx | N/A | Sidebar fixed width no responsive breakpoint. | P2-MEDIUM | Sidebar overlaps content on small screens. | Add responsive breakpoints. Make sidebar collapsible. | RESP-006, ADMIN-010 | M |
| RESP-006 | RESP | apps/web/components/layout/Sidebar.tsx | N/A | No hamburger menu. | P2-MEDIUM | No way to toggle sidebar on mobile. | Implement hamburger menu button. | RESP-001, ADMIN-010 | M |
| RTL-020 | RTL | apps/web/components/ | N/A | No dir attribute toggle mechanism. | P2-MEDIUM | Cannot dynamically switch text direction. | Implement dir toggle context/provider. | RTL-001, I18N-005 | M |
| RTL-021 | RTL | apps/web/ | N/A | No CSS logical properties. | P2-MEDIUM | RTL support requires manual CSS overrides. | Migrate all physical properties to logical equivalents. | RTL-001, RTL-022 | L |
| DB-003 | DB | supabase/migrations/ | N/A | No index on appointments(start_time, doctor_id). | P2-MEDIUM | Slow appointment queries when filtering by doctor and time. | Create composite index on appointments(start_time, doctor_id). | DB-004, PERF-008 | S |
| DB-010 | DB | supabase/migrations/ | N/A | No composite indexes. | P2-MEDIUM | Complex queries are extremely slow. | Create composite indexes for common multi-column queries. | DB-003, PERF-008 | M |
| SCHED-004 | SCHED | apps/web/lib/scheduling/ | N/A | Timezone handling inconsistent. | P2-MEDIUM | Appointment times display incorrectly across timezones. | Standardize on UTC storage with timezone conversion. | SCHED-001, I18N-001 | L |
| SCHED-008 | SCHED | apps/web/lib/scheduling/ | N/A | No appointment reminders integration tested. | P2-MEDIUM | Appointment reminders may not be sent. | Test reminder system end-to-end. | SCHED-009, COMM-001 | L |
| SCHED-009 | SCHED | apps/web/lib/scheduling/engine.ts | N/A | Buffer time logic may have edge cases. | P2-MEDIUM | Appointments may overlap when buffer time is considered. | Audit buffer time logic for all edge cases. | SCHED-001, SCHED-005 | M |
| SCHED-012 | SCHED | apps/web/lib/scheduling/ | N/A | No waiting list auto-assignment. | P2-MEDIUM | Waitlisted patients don't get notified when slots open. | Implement waiting list auto-assignment algorithm. | SCHED-008, BOOK-013 | L |
| BOOK-005 | COMM | apps/web/app/api/bookings/route.ts | N/A | No email confirmation. | P2-MEDIUM | Patients have no written confirmation. | Implement email confirmation flow. | BOOK-006, COMM-001 | M |
| BOOK-006 | COMM | apps/web/app/api/bookings/route.ts | N/A | No SMS confirmation. | P2-MEDIUM | Patients without email access have no confirmation. | Implement SMS confirmation flow. | BOOK-005, COMM-001 | M |
| COMM-006 | COMM | apps/web/lib/communication/ | N/A | No message retry mechanism. | P2-MEDIUM | Important notifications may be lost permanently. | Implement retry queue with exponential backoff. | COMM-001, JOB-002 | M |
| COMM-007 | COMM | apps/web/lib/communication/ | N/A | No real-time chat verified. | P2-MEDIUM | Doctor-patient real-time communication is unreliable. | Verify real-time chat implementation. | CHAT-001, COMM-001 | L |
| CHAT-004 | COMM | apps/web/lib/chat/ | N/A | No typing indicators. | P2-MEDIUM | Poor chat experience. | Implement typing indicators using Supabase Realtime. | CHAT-001, COMM-007 | M |
| CHAT-006 | COMM | apps/web/lib/chat/ | N/A | No offline message queue. | P2-MEDIUM | Messages sent while recipient is offline are lost. | Implement offline message queue. | CHAT-001, COMM-007 | L |
| JOB-002 | SCHED | apps/web/lib/jobs/ | N/A | No retry backoff strategy. | P2-MEDIUM | Automated tasks stop working after first failure. | Implement retry with exponential backoff. | JOB-001, JOB-003 | M |
| JOB-003 | SCHED | apps/web/lib/jobs/ | N/A | No dead-letter queue. | P2-MEDIUM | Failed jobs are silently lost. | Create dead-letter queue for failed jobs. | JOB-002, DEPLOY-010 | M |
| BILL-005 | BILL | apps/web/lib/billing/ | N/A | No automated billing cycle. | P2-MEDIUM | Billing operations are manual and error-prone. | Implement automated billing cycles. | BILL-007, JOB-001 | L |
| BILL-010 | BILL | apps/web/app/admin/billing/ | N/A | No billing portal integration. | P2-MEDIUM | Patients must contact clinic for billing information. | Integrate billing portal. | BILL-002, BILL-001 | L |
| BILL-012 | BILL | apps/web/lib/billing/ | N/A | No dunning management. | P2-MEDIUM | Revenue loss from failed payments. | Implement dunning management workflow. | BILL-005, BILL-007 | L |
| ADMIN-007 | AUTH | apps/admin/ | N/A | No admin audit logging. | P2-MEDIUM | No record of who did what in the admin panel. | Implement audit logging middleware. | ADMIN-005, PRIV-017 | L |
| ADMIN-008 | AUTH | apps/admin/ | N/A | No admin impersonation UI. | P2-MEDIUM | Super-admin cannot impersonate clinic admins. | Implement admin impersonation feature. | ADMIN-007, AUTH-001 | L |
| MKT-001 | I18N | apps/marketing/ | N/A | NO Arabic/RTL support in marketing site. | P2-MEDIUM | Marketing site inaccessible to Arabic-speaking patients. | Apply RTL support to marketing site. | RTL-001, RTL-019, I18N-005 | L |
| MKT-005 | SEO | apps/marketing/ | N/A | No sitemap.xml. | P2-MEDIUM | Reduced SEO visibility. | Generate sitemap.xml automatically. | MKT-004, SEO-003 | S |
| MKT-007 | SEO | apps/marketing/ | N/A | No OpenGraph tags. | P2-MEDIUM | Poor social media sharing experience. | Add OpenGraph meta tags to all pages. | MKT-004, SEO-003 | S |
| SEO-001 | SEO | apps/marketing/ | N/A | No canonical tags. | P2-MEDIUM | Search engines may penalize for duplicate content. | Add canonical URL tags to all pages. | MKT-003, I18N-002 | S |
| SEO-002 | SEO | apps/marketing/ | N/A | No structured data. | P2-MEDIUM | Missing rich snippet opportunities. | Add JSON-LD structured data. | MKT-004, MKT-009 | M |
| PERF-003 | PERF | apps/web/ | N/A | No image optimization. | P2-MEDIUM | Slow page load times due to large images. | Use Next.js Image component. Convert to WebP/AVIF. | PERF-013, UX-031 | M |
| PERF-004 | PERF | apps/web/ | N/A | No font optimization. | P2-MEDIUM | Slow font loading. Flash of unstyled text. | Subset fonts. Use font-display: swap. | PERF-013, PERF-014 | M |
| PERF-006 | PERF | apps/web/ | N/A | No CDN configuration. | P2-MEDIUM | Slow asset delivery globally. | Configure CDN for static assets. | DEPLOY-012, PERF-005 | M |
| PERF-017 | PERF | apps/web/components/ | N/A | No debounce/throttle for search inputs. | P2-MEDIUM | Excessive API calls during typing. | Implement debounce (300ms) for search inputs. | PERF-018, PERF-008 | S |
| PERF-018 | PERF | apps/web/components/ | N/A | No virtualization for long lists. | P2-MEDIUM | Browser performance degrades with many items. | Implement windowed/virtualized lists. | PERF-007, PERF-018 | L |
| RBAC-004 | AUTH | apps/web/app/api/appointments/route.ts | N/A | Doctor role can only manage own appointments but not enforced. | P2-MEDIUM | Doctors may view or modify other doctors' appointments. | Add API-level authorization check. | RBAC-001, DOC-014 | M |
| RBAC-007 | TEST | tests/ | N/A | No RBAC test coverage. | P2-MEDIUM | Authorization bugs may exist undetected. | Create comprehensive RBAC test suite. | TEST-001, RBAC-001 | L |
| RBAC-008 | AUTH | apps/shared/lib/roles.ts | N/A | Owner and manager have nearly identical permissions. | P2-MEDIUM | Role definitions are confusing. | Redefine role permissions with clear distinctions. | RBAC-001, RBAC-004 | M |
| MT-006 | DB | apps/web/lib/ | N/A | get_current_clinic_id may return stale context. | P2-MEDIUM | Users may operate under wrong clinic context. | Invalidate clinic context on logout, role change, and clinic switch. | MT-001, RLS-015 | M |
| DB-013 | DB | supabase/migrations/ | N/A | No database-level constraints for appointment status transitions. | P2-MEDIUM | Appointments can be set to invalid states. | Add CHECK constraints for valid status transitions. | DB-014, SCHED-006 | M |
| DB-017 | DB | supabase/migrations/ | N/A | audit_logs may grow unbounded. | P2-MEDIUM | Database table grows indefinitely. | Implement table partitioning or archiving. | DB-015, DEPLOY-010 | M |
| COMM-005 | COMM | apps/web/lib/communication/ | N/A | No delivery tracking verification. | P2-MEDIUM | Cannot confirm that notifications reach patients. | Implement delivery tracking with message status callbacks. | COMM-006, JOB-001 | L |
| COMM-010 | COMM | apps/web/lib/chat/ | N/A | No file/attachment support in chat. | P2-MEDIUM | Doctor-patient communication is limited to text only. | Implement file attachment in chat. | COMM-001, PRIV-006 | L |
| PRIV-001 | PRIV | apps/web/ | N/A | No data export workflow. | P2-MEDIUM | Non-compliant with GDPR right to data portability. | Implement data export feature. | PRIV-002, PRIV-010 | L |
| PRIV-002 | PRIV | apps/web/lib/ | N/A | No automated data deletion workflow. | P2-MEDIUM | Non-compliant with GDPR right to erasure. | Implement automated data deletion workflow. | PRIV-005, PRIV-010 | L |
| PRIV-004 | PRIV | docs/ | N/A | No GDPR/HIPAA compliance documentation. | P2-MEDIUM | Legal and compliance risk. | Create comprehensive compliance documentation. | PRIV-014, PRIV-012 | L |
| PRIV-010 | PRIV | apps/web/ | N/A | No patient right-to-erasure implementation. | P2-MEDIUM | Direct violation of GDPR Article 17. | Implement right-to-erasure workflow. | PRIV-002, PRIV-005 | L |
| DEPLOY-005 | DEPLOY | supabase/config.toml | N/A | No Supabase production configuration verified. | P2-MEDIUM | Production database may have insufficient resources. | Verify all Supabase production configurations. | DEPLOY-006, DEPLOY-010 | M |
| DEPLOY-010 | DEPLOY | apps/web/ | N/A | No monitoring/alerting. | P2-MEDIUM | Issues go undetected until users report them. | Set up monitoring and alerting. | DEPLOY-009, DEPLOY-012 | L |
| DEPLOY-011 | DEPLOY | apps/web/ | N/A | No staging environment. | P2-MEDIUM | Bugs reach production directly. | Set up staging environment. | DEPLOY-003, TEST-008 | L |
| I18N-001 | I18N | apps/web/i18n/ | N/A | Default locale issues. | P2-MEDIUM | Users see content in unexpected languages. | Configure proper default locale detection. | I18N-007, I18N-006 | M |
| I18N-005 | I18N | apps/web/components/ | N/A | No language switcher component. | P2-MEDIUM | Users cannot change language manually. | Implement language switcher dropdown. | I18N-001, I18N-006 | M |
| I18N-006 | I18N | apps/web/middleware.ts | N/A | No locale detection. | P2-MEDIUM | All users see the same language regardless of browser settings. | Implement automatic locale detection. | I18N-001, I18N-005 | M |
| RTL-015 | RTL | apps/web/components/ui/charts.tsx | N/A | Charts not RTL-aware. | P2-MEDIUM | Data visualizations incorrect in RTL mode. | Use RTL-aware chart libraries. | RTL-001, RTL-007 | M |
| UX-031 | UX | apps/web/components/ | N/A | Uses native <img> instead of Next.js <Image />. | P2-MEDIUM | Images not optimized. | Replace all <img> tags with <Image /> component. | PERF-003, PERF-013 | M |
| UX-032 | PERF | apps/web/components/ | N/A | Unnecessary useCallback dependencies. | P2-MEDIUM | useCallback provides no performance benefit. | Review all useCallback and useMemo hooks. | PERF-001, PERF-018 | S |
| UX-033 | TEST | tests/ | N/A | console.log statements left in test files. | P2-MEDIUM | Test output cluttered with debug logging. | Remove all console.log statements from test files. | TEST-001, TEST-008 | S |
| UX-040 | UX | apps/web/components/ui/ | N/A | Border radius inconsistency. | P2-MEDIUM | Visual inconsistency across the UI. | Define border radius tokens. | UX-041, UX-017 | S |
| UX-041 | UX | apps/web/components/ | N/A | Spacing units not fully consistent. | P2-MEDIUM | Visual inconsistency and misalignment. | Define spacing tokens in Tailwind config. | UX-040, UX-017 | S |

---

## P3-LOW

| ID | Category | File | Line | Problem | Severity | Impact | Recommended Fix | Dependency | Estimated Complexity |
|----|----------|------|------|---------|----------|--------|-----------------|------------|----------------------|
| UX-034 | UX | apps/web/components/ | N/A | _id unused variable. | P3-LOW | Clutters codebase. | Remove unused _id variable. | UX-033, PERF-001 | S |
| UX-035 | UX | apps/web/components/ui/ | N/A | No aria-labels on decorative icons. | P3-LOW | Accessibility issue for screen reader users. | Add aria-hidden='true' to decorative icons. | UX-036, UX-019 | S |
| UX-036 | UX | apps/web/components/layout/ | N/A | No skip-to-content link. | P3-LOW | Accessibility regression for keyboard users. | Add skip-to-content link as first focusable element. | UX-035, UX-019 | S |
| UX-037 | UX | apps/web/components/ | N/A | No reduced motion support. | P3-LOW | Users with vestibular disorders may experience discomfort. | Add @media (prefers-reduced-motion: reduce) CSS rule. | UX-019, RESP-009 | S |
| UX-038 | PERF | apps/web/components/ | N/A | Icon library not tree-shaken. | P3-LOW | Unnecessary JavaScript bundle size increase. | Switch to tree-shakeable icon library. | PERF-001, PERF-002 | S |
| UX-039 | UX | apps/web/components/ | N/A | Some pages use different font weights. | P3-LOW | Visual inconsistency. | Define font weight tokens in design system. | UX-041, UX-017 | S |
| UX-042 | UX | apps/web/components/ui/ | N/A | Some buttons use different sizes. | P3-LOW | Visual inconsistency in interactive elements. | Define button size variants. | UX-040, UX-041 | S |
| RESP-010 | RESP | apps/web/components/ui/toast.tsx | N/A | Toast notifications may cover content. | P3-LOW | Toast notifications may block user interaction. | Reposition toast notifications. | RESP-011, UX-012 | S |
| DB-002 | DB | supabase/migrations/ | N/A | super_admin_access trigger not on all tables. | P3-LOW | Inconsistent super-admin access control. | Add super_admin_access trigger to all tables. | RLS-001, RLS-012 | M |
| DB-004 | DB | supabase/migrations/ | N/A | No index on patients(clinic_id, created_at). | P3-LOW | Patient list queries are slow. | Create index on patients(clinic_id, created_at). | DB-003, PERF-008 | S |
| DB-006 | DB | supabase/migrations/ | N/A | No index on notifications(clinic_id, created_at). | P3-LOW | Notification panels load slowly. | Create index on notifications(clinic_id, created_at DESC). | DB-008, COMM-008 | S |
| MIG-001 | DEPLOY | supabase/migrations/ | N/A | Migration ordering risks. | P3-LOW | Migrations may fail if executed in wrong order. | Review migration dependencies. | MIG-004, DEPLOY-016 | M |
| SCHED-003 | SCHED | apps/web/lib/scheduling/ | N/A | Duplicate logic between engine.ts and slots.ts. | P3-LOW | Code duplication makes maintenance difficult. | Extract shared logic into utility functions. | SCHED-001, SCHED-005 | M |
| BOOK-003 | API | apps/web/app/api/bookings/route.ts | N/A | No booking validation against real constraints. | P3-LOW | Invalid bookings are created. | Add comprehensive validation. | SCHED-005, SCHED-009 | M |
| RECP-001 | UX | apps/web/app/reception/ | N/A | No queue management system. | P3-LOW | Reception uses manual queue management. | Implement digital queue management system. | RECP-002, RECP-009 | L |
| DOC-001 | UX | apps/web/app/doctor/ | N/A | No dedicated doctor workspace page. | P3-LOW | Doctor experience is generic. | Create dedicated doctor workspace. | DOC-002, DOC-003 | XL |
| CHAT-005 | COMM | apps/web/lib/chat/ | N/A | No file sharing in chat. | P3-LOW | Communication limited to text. | Implement file sharing in chat. | COMM-010, CHAT-001 | L |
| BILL-004 | BILL | apps/web/lib/billing/ | N/A | Invoice PDF generation not tested. | P3-LOW | Invoices may be incorrectly formatted. | Test invoice PDF generation thoroughly. | BILL-005, BILL-016 | M |
| ADMIN-009 | UX | apps/admin/ | N/A | No admin search/navigation. | P3-LOW | Admin users must manually navigate. | Implement global search bar. | ADMIN-014, ADMIN-015 | M |
| DEPLOY-002 | DEPLOY | apps/web/ | N/A | No docker-compose.yml. | P3-LOW | Local development requires manual setup. | Create docker-compose.yml. | DEPLOY-001, DEPLOY-003 | M |
| DEPLOY-007 | DEPLOY | docs/ | N/A | No deployment documentation. | P3-LOW | Deployment process is undocumented. | Create comprehensive deployment documentation. | DEPLOY-003, DEPLOY-008 | L |
| I18N-002 | I18N | apps/web/i18n/config.ts | N/A | localePrefix as-needed confusing. | P3-LOW | URLs may or may not have locale prefix. | Standardize locale prefix behavior. | MKT-003, I18N-001 | M |
| RTL-004 | RTL | apps/web/components/ui/chevron.tsx | N/A | Chevron icons not mirrored. | P3-LOW | Chevron icons look wrong in RTL mode. | Mirror chevron icons using CSS transforms. | RTL-001, RTL-014 | S |
| RTL-024 | RTL | apps/web/ | N/A | No Arabic font loaded. | P3-LOW | Arabic text looks unprofessional. | Load Arabic font (Cairo, Tajawal). | RTL-001, I18N-005 | S |

---

## Summary Statistics

| Severity | Count |
|----------|-------|
| P0-CRITICAL | 25 |
| P1-HIGH | 36 |
| P2-MEDIUM | 60 |
| P3-LOW | 24 |
| **Total** | **145** |

---

*Generated from comprehensive platform audit of COS Clinic Operating System.*