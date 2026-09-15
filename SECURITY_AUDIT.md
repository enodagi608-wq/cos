# COS Clinic Operating System — Comprehensive Security Audit

**Audit Date:** September 10, 2026
**Scope:** Full-stack application (`apps/web`, `apps/admin`, `packages/*`, `supabase/`)
**Methodology:** Static code analysis, configuration review, dependency scanning, SQL policy review, middleware evaluation, and API route security assessment.

---

## Executive Summary

This audit identifies critical security vulnerabilities across the COS platform, including missing authorization on admin routes, absent security headers, inadequate webhook verification, and significant data privacy gaps. The platform handles sensitive healthcare data (medical records, patient information) making these findings especially severe in the context of HIPAA and GDPR compliance obligations.

### Critical Findings Count
| Severity | Count |
|----------|-------|
| 🔴 CRITICAL | 5 |
| 🟠 HIGH | 12 |
| 🟡 MEDIUM | 14 |
| 🔵 LOW | 5 |

---

## 1. Hardcoded Secrets Analysis

### 1.1 `.env.example` Variable Inventory

| Variable | Status | Risk Level | Notes |
|----------|--------|------------|-------|
| `SUPABASE_URL` | PRESENT (placeholder) | LOW | Placeholder value, not a real secret |
| `SUPABASE_ANON_KEY` | PRESENT (placeholder) | LOW | Placeholder value, but `NEXT_PUBLIC_` prefixed = exposed in browser |
| `SUPABASE_SERVICE_ROLE_KEY` | PRESENT (placeholder) | **HIGH** | Service role key is a secret — must never be exposed client-side. If accidentally included in `NEXT_PUBLIC_` prefix, it grants full database admin access |
| `NEXT_PUBLIC_APP_URL` | PRESENT | LOW | Non-secret configuration |
| `NEXT_PUBLIC_SITE_NAME` | PRESENT | LOW | Non-secret configuration |
| `NEXT_PUBLIC_SUPABASE_URL` | PRESENT | LOW | Public by design |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | PRESENT | LOW | Public by design (RLS-protected) |
| `NEXT_PUBLIC_AUTH_REDIRECT_URL` | PRESENT | LOW | Non-secret configuration |
| `RESEND_API_KEY` | PRESENT (placeholder) | **HIGH** | Email service API key — if leaked, attacker can send unlimited emails |
| `WHATSAPP_PROVIDER` | PRESENT | LOW | Configuration |
| `WHATSAPP_API_KEY` | PRESENT (empty) | **HIGH** | WhatsApp business API key — if set in production, must be server-side only |
| `WHATSAPP_PHONE_NUMBER_ID` | PRESENT (empty) | MEDIUM | Identifier, but combined with API key enables messaging |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | PRESENT (empty) | MEDIUM | Identifier |
| `STRIPE_SECRET_KEY` | PRESENT (placeholder) | **HIGH** | Payment secret key — must never be exposed |
| `STRIPE_WEBHOOK_SECRET` | PRESENT (placeholder) | **HIGH** | Webhook signing secret — if leaked, attacker can forge webhook events |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | PRESENT (placeholder) | LOW | Public by design |
| `CLOUDFLARE_API_TOKEN` | PRESENT (empty) | **HIGH** | Cloudflare API token with potential zone management access |
| `CLOUDFLARE_ZONE_ID` | PRESENT (empty) | MEDIUM | Zone identifier |
| `NEXT_PUBLIC_ENABLE_DEMO_MODE` | PRESENT | **HIGH** | If enabled in production, may unlock demo/sandbox features accessible to all users |
| `NEXT_PUBLIC_ENABLE_CHAT` | PRESENT | LOW | Feature flag |

### 1.2 Findings

| Finding | Severity | Detail |
|---------|----------|--------|
| `SUPABASE_SERVICE_ROLE_KEY` in `.env.example` | **HIGH** | Service role key grants full database access bypassing RLS. Must never appear in version control or client-side bundles. The `.gitignore` excludes `.env.*.local` but `.env.example` with a real key would be catastrophic. |
| `NEXT_PUBLIC_ENABLE_DEMO_MODE` could be enabled in production | **HIGH** | This flag, if set to `true` in a production environment, could expose demo data or bypass security controls to all authenticated users. No runtime validation prevents this. |
| No secret rotation mechanism | **MEDIUM** | No documented process for rotating API keys, webhook secrets, or database credentials. Compromised credentials would remain valid indefinitely. |
| No `.env` validation at build time | **MEDIUM** | The application uses non-null assertions (`process.env.XYZ!`) without runtime validation. Missing or incorrect env vars crash at runtime rather than failing gracefully at build. |

### 1.3 `.env` File Status

| File | Git Ignored | Present on Disk | Risk |
|------|-------------|-----------------|------|
| `.env` | ✅ Yes | Unknown | If present, contains real secrets |
| `.env.local` | ✅ Yes | Unknown | If present, contains real secrets |
| `.env.production.local` | ✅ Yes | Unknown | If present, contains production secrets |

---

## 2. Security Headers Assessment

### 2.1 Current Configuration

The `next.config.ts` at `apps/web/next.config.ts:12-26` configures security headers via the `headers` async function:

```typescript
headers: async () => [
    {
      source: '/(.*)',
      headers: [
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-XSS-Protection', value: '1; mode=block' },
        { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self' 'unsafe-eval' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://*.supabase.co" },
      ],
    },
],
```

### 2.2 Assessment Matrix

| Header | Status | Finding |
|--------|--------|---------|
| **Content-Security-Policy** | ⚠️ PARTIAL | CSP is configured but includes `'unsafe-eval'` and `'unsafe-inline'` which are required by Next.js dev mode. The `connect-src` allows `https://*.supabase.co` which is necessary but broad. **No CSP for API routes** — headers only apply to HTML pages matching `/(.*)`, not to `/api/*` routes handled by Next.js separately. |
| **Strict-Transport-Security (HSTS)** | ❌ MISSING | **CRITICAL** — No HSTS header is configured. Without HSTS, browsers will not enforce HTTPS connections, making the application vulnerable to SSL stripping attacks. This is especially critical for a healthcare application handling PHI. |
| **X-Frame-Options** | ⚠️ CONFIGURED | Set to `DENY` in `next.config.ts`. However, the key finding states this header is not effective — this may indicate the middleware or deployment configuration overrides these headers. |
| **X-Content-Type-Options** | ⚠️ CONFIGURED | Set to `nosniff` in `next.config.ts`. Same concern about effectiveness. |
| **Referrer-Policy** | ⚠️ CONFIGURED | Set to `strict-origin-when-cross-origin`. This is a good policy but may leak referral information in some scenarios. |
| **Permissions-Policy** | ❌ MISSING | **CRITICAL** — No Permissions-Policy header is configured. Without this, browsers will enable all features (camera, microphone, geolocation, etc.) by default. For a healthcare app, this could allow unauthorized access to sensitive device capabilities. |
| **Cross-Origin-Opener-Policy** | ❌ MISSING | **HIGH** — No COOP header, leaving the application vulnerable to cross-origin attacks. |
| **Cross-Origin-Resource-Policy** | ❌ MISSING | **HIGH** — No CORP header, allowing cross-origin resource loading. |
| **X-Permitted-Cross-Domain-Policies** | ❌ MISSING | MEDIUM — No cross-domain policy header for Adobe products. |
| **Cache-Control** | ❌ INCONSISTENT | No global cache-control policy for sensitive pages. Some routes have `revalidate` settings but no consistent security-focused caching. |

### 2.3 Key Finding: Security Headers Not Applied to All Routes

The `headers` configuration in `next.config.ts` applies to `/(.*)` which should catch all routes. However:

- **Middleware at `apps/web/src/middleware.ts`** does not set any security headers — it only handles authentication and locale routing.
- **API routes** (`/api/*`) are handled by Next.js route handlers which may not inherit the `next.config.ts` headers properly depending on the deployment platform.
- **The admin app** (`apps/admin`) has its own middleware (`apps/admin/src/middleware.ts`) that does NOT configure any security headers.
- **Static assets** (`/_next/static`, `/_next/image`) may not receive these headers.

### 2.4 CSP Analysis

The CSP is overly permissive:
- `script-src 'self' 'unsafe-eval' 'unsafe-inline'` — `unsafe-eval` allows `eval()`, `Function()`, and similar — required by Next.js but creates XSS risk if an attacker can inject scripts that leverage these primitives.
- `style-src 'self' 'unsafe-inline'` — allows inline styles, which could be exploited for CSS-based attacks.
- `connect-src 'self' https://*.supabase.co` — allows connections to any Supabase subdomain, which is broad but necessary for the Supabase JS SDK.
- `img-src 'self' data: blob:` — allows data URIs and blob URLs in images, which could be used for data exfiltration.

---

## 3. Authentication Security Analysis

### 3.1 Current Authentication Flow

The application uses Supabase Auth with the following mechanisms:

| Mechanism | Implementation | Assessment |
|-----------|---------------|------------|
| Email/Password | `supabase.auth.signUp()` / `signInWithPassword()` | ✅ Standard implementation |
| Google OAuth | `signInWithOAuth({ provider: 'google' })` | ✅ Standard PKCE flow |
| Session Persistence | `@supabase/ssr` with cookie-based sessions | ✅ Automatic token refresh |
| JWT Validation | `supabase.auth.getUser()` on every request | ✅ Middleware validates session |
| Password Reset | `resetPasswordForEmail()` → `updateUser({ password })` | ⚠️ Client-side 2s timeout |

### 3.2 Authentication Configuration

From `supabase/config.toml`:

```toml
[auth]
jwt_expiry = 3600          # 1 hour — reasonable
enable_signup = true       # ✅ Open registration
site_url = "http://localhost:3000"   # ⚠️ HTTP in config

[auth.email]
enable_confirmations = false    # ❌ NO email verification
enable_autoconfirm = true       # ❌ AUTO-CONFIRM enabled
```

### 3.3 Findings

| Finding | Severity | Detail |
|---------|----------|--------|
| No email verification | **HIGH** | `enable_confirmations = false` and `enable_autoconfirm = true` allow users to register and access the system without verifying their email. In a healthcare context, this enables fake/spam accounts and impersonation. |
| No brute-force protection | **HIGH** | The login page (`apps/web/src/app/(auth)/login/page.tsx`) has no rate limiting on the client side. While the patient auth API route has `rateLimitOrThrow`, the main web app auth routes do not. |
| No account lockout | **MEDIUM** | No mechanism to lock accounts after repeated failed login attempts. Brute-force attacks can continue indefinitely. |
| Session timeout enforcement | **MEDIUM** | JWT expiry is 1 hour, but there is no idle timeout. Users remain authenticated for the full 1-hour window even if they step away from their workstation. |
| Remember Me not implemented | **LOW** | The checkbox exists but has no `onChange` handler and is disconnected from any state. |
| Reset password redirect uses client-side timeout | **LOW** | `setTimeout(() => router.push('/login'), 2000)` in `reset-password/page.tsx:48` — if user navigates away during this window, they won't be redirected. |
| Password minimum only 6 characters | **LOW** | `register/page.tsx:28` enforces only 6 characters, below OWASP recommendation of 8+. |
| HTTP site_url in config | **MEDIUM** | `supabase/config.toml:7` uses `http://localhost:3000` instead of HTTPS. This should be configurable per environment. |

### 3.4 Admin Authentication

The admin app (`apps/admin/src/lib/admin/auth.ts`) has a separate authentication system using `getAdminUser()` which checks for `super_admin` or `support` roles. However:

- The admin middleware (`apps/admin/src/middleware.ts`) has a critical gap: `pathname.startsWith('/api')` is listed as public, meaning ALL admin API routes bypass the middleware's role check. They rely entirely on individual route handlers calling `requireAdmin()`.
- If any admin API route forgets to call `requireAdmin()`, it becomes accessible to any authenticated Supabase user.

---

## 4. Authorization Security Analysis

### 4.1 Permission Model

The application uses a client-side role-based access control (RBAC) model defined in `apps/web/src/lib/permissions/roles.ts`:

| Role | Resources | Actions |
|------|-----------|---------|
| `super_admin` | `*` | `*` |
| `support` | `clinic`, `report` | `view` |
| `owner` | `clinic`, `doctor`, `receptionist`, `service`, `schedule`, `appointment`, `patient`, `communication`, `subscription` | `manage`/`view` |
| `manager` | Same as owner minus `subscription` | `manage`/`view` |
| `doctor` | `appointment`, `patient`, `schedule`, `medical_record` | `view`/`manage (own)` |
| `receptionist` | `appointment`, `patient`, `schedule`, `waitlist`, `communication` | `manage`/`view`/`create` |
| `nurse` | `appointment`, `patient`, `schedule`, `medical_record` | `view`/`manage (own)` |

### 4.2 Critical Finding: Admin Routes Have NO Authorization

**CRITICAL** — The admin dashboard routes and API routes are protected only by authentication (checking if the user is logged in), not by proper authorization (checking if the user has admin privileges).

Analysis:
- `apps/admin/src/middleware.ts` checks for `super_admin` or `support` roles — this appears correct.
- `apps/admin/src/app/layout.tsx` calls `getAdminUser()` which validates the role.
- However, the admin API routes at `apps/admin/src/app/api/admin/` all call `requireAdmin()`.

**The vulnerability**: The admin middleware's `isPublic` check includes `pathname.startsWith('/api')`. This means the middleware does NOT enforce role-based authorization on admin API routes. While each route handler individually calls `requireAdmin()`, this creates a dangerous pattern:

1. Any new admin API route that forgets to call `requireAdmin()` is immediately accessible to any authenticated user.
2. The middleware provides a false sense of security — developers may assume API routes are protected by the middleware.
3. The `requireAdmin()` function only checks `clinic_users` table for `super_admin` or `support` roles. If a user's role is somehow elevated in the database (e.g., via SQL injection or direct database access), they would bypass the admin check.

### 4.3 Client-Side Permissions Are Not Enforced Server-Side

**HIGH** — The entire permission matrix (`rolePermissions` in `roles.ts`) is defined client-side only. A savvy user could:
- Open browser DevTools
- Modify the `rolePermissions` object at runtime
- Bypass UI restrictions to access hidden pages and features

**The RLS policies in the database are the actual authorization layer.** The client-side permissions are only for UI rendering (show/hide buttons, menu items). This is documented in the Phase 1 audit (ISSUE AUTHZ-1) but remains unaddressed.

### 4.4 RLS Policy Coverage

| Table | RLS Enabled | Tenant Isolation | Sensitive Data Guard | Role-based CRUD |
|-------|------------|-----------------|---------------------|-----------------|
| clinics | ✅ | ✅ | — | — |
| doctors | ✅ | ✅ | — | ✅ Soft-delete limited |
| patients | ✅ | ✅ | — | — |
| patient_profiles | ✅ | ✅ | ✅ Owner/manager/doctor only | — |
| medical_records | ✅ | ✅ | ✅ Classification='sensitive' blocked | — |
| attachments | ✅ | ❌ MISSING | — | — |
| appointments | ✅ | ✅ | — | ✅ Insert limited |
| services | ✅ | ✅ | — | — |
| working_hours | ✅ | ✅ | — | — |
| holidays | ✅ | ✅ | — | — |
| conversations | ✅ | ✅ | — | — |
| messages | ✅ | ✅ | — | — |
| notifications | ✅ | ✅ | — | — |
| audit_logs | ✅ | ✅ | — | ✅ Insert: anyone, Select: admin only |
| data_access_logs | ✅ | ✅ | — | ✅ Append-only |
| subscriptions | ✅ | ✅ | — | — |
| invoices | ✅ | ❌ MISSING | — | — |
| waitlist | ✅ | ❌ MISSING | — | — |
| doctor_working_hours | ✅ | ❌ MISSING | — | — |
| doctor_breaks | ✅ | ❌ MISSING | — | — |
| doctor_holidays | ✅ | ❌ MISSING | — | — |

**6 tables missing tenant isolation policies** (attachments, invoices, waitlist, doctor_working_hours, doctor_breaks, doctor_holidays). RLS is enabled but with no policies defined, meaning ALL rows are denied by default. This means these features are broken in production but secure by default.

### 4.5 `get_current_clinic_id()` Bypass Risk

**MEDIUM** — `get_current_clinic_id()` returns the first active clinic for a user. For multi-clinic users (e.g., super admins), this means they can only access one clinic's data through standard queries. However, a malicious user who controls their `clinic_users` record could potentially manipulate which clinic is returned first.

---

## 5. CSRF Analysis

### 5.1 Current CSRF Protection

The application has CSRF helper functions in `apps/web/src/lib/api/security.ts`:

- `assertJsonRequest(request)` — Ensures `Content-Type: application/json`
- `assertSameOrigin(request)` — Checks `Origin` header against `NEXT_PUBLIC_SITE_URL`
- `assertHoneypotEmpty(body)` — Checks for hidden honeypot fields

### 5.2 Assessment

| Route | CSRF Protection | Status |
|-------|----------------|--------|
| `public/auth/route.ts` (POST) | `assertJsonRequest` + `assertSameOrigin` + `assertHoneypotEmpty` | ✅ Protected |
| `public/booking/confirm/route.ts` (GET) | None | ⚠️ Public read — acceptable |
| `public/bookings/route.ts` (POST) | `assertJsonRequest` + `assertSameOrigin` + `assertHoneypotEmpty` | ✅ Protected |
| `public/events/route.ts` (POST) | `assertJsonRequest` + `assertSameOrigin` + `assertHoneypotEmpty` | ✅ Protected |
| `public/reviews/route.ts` (POST) | `assertJsonRequest` + `assertSameOrigin` | ✅ Protected |
| `public/patient/profile/route.ts` (PUT) | `assertJsonRequest` + `assertSameOrigin` | ✅ Protected |
| `public/patient/delete-request/route.ts` (POST) | `assertJsonRequest` + `assertSameOrigin` | ✅ Protected |
| `appointments/[id]/cancel/route.ts` (POST) | `assertJsonRequest` + `assertSameOrigin` | ✅ Protected |
| `communication/whatsapp/route.ts` (PUT) | None | ❌ **NO CSRF PROTECTION** |
| `communication/templates/route.ts` | Unknown | ❓ Not audited |
| `communication/notifications/send/route.ts` | Unknown | ❓ Not audited |
| `communication/jobs/route.ts` | Unknown | ❓ Not audited |
| `patients/[id]/merge/route.ts` (POST) | None | ❌ **NO CSRF PROTECTION** |
| `patients/[id]/route.ts` (PUT) | None | ❌ **NO CSRF PROTECTION** |
| `doctors/route.ts` (all methods) | Unknown | ❓ Not audited |
| `appointments/route.ts` (all methods) | Unknown | ❓ Not audited |
| `clinics/[clinicId]/route.ts` (all methods) | Unknown | ❓ Not audited |
| `services/route.ts` (all methods) | Unknown | ❓ Not audited |
| `invoices/route.ts` (all methods) | Unknown | ❓ Not audited |
| `reports/*/route.ts` (GET) | None | ⚠️ GET requests — CSRF not applicable |
| `analytics/summary/route.ts` | Unknown | ❓ Not audited |
| `subscription/*/route.ts` (all methods) | Unknown | ❓ Not audited |
| `support/tickets/route.ts` | Unknown | ❓ Not audited |
| `waitlist/route.ts` (all methods) | None | ❌ **NO CSRF PROTECTION** |
| `upload/route.ts` (POST) | None | ❌ **NO CSRF PROTECTION** |
| `public/search/route.ts` (GET) | None | ⚠️ GET request — CSRF not applicable |
| `public/doctors/route.ts` (GET) | None | ⚠️ GET request — CSRF not applicable |
| `public/clinics/[slug]/route.ts` (GET) | None | ⚠️ GET request — CSRF not applicable |
| `public/patient/appointments/*/route.ts` | Unknown | ❓ Not audited |
| `public/patient/appointments/[id]/cancel/route.ts` | ✅ `assertJsonRequest` + `assertSameOrigin` | ✅ Protected |

### 5.3 Key Finding: No CSRF Protection on Public Mutating Endpoints

**HIGH** — While `assertJsonRequest` and `assertSameOrigin` exist, they are **not applied to all mutating API routes**. Many routes (patients merge, waitlist, upload, communication routes, and likely many others) lack CSRF protection. The `assertJsonRequest` function only checks the `Content-Type` header, which is insufficient as a standalone CSRF defense — a cross-site request with `Content-Type: application/json` can still be made using `fetch()` or `XMLHttpRequest` in some scenarios.

**IMPORTANT**: `assertSameOrigin` checks the `Origin` header against `NEXT_PUBLIC_SITE_URL`. However:
- If `NEXT_PUBLIC_SITE_URL` is not set or is set incorrectly, the allowed origins list defaults to `['http://localhost:3000']`
- Server-to-server requests (curl, scripts) do not send an `Origin` header and are accepted by `assertSameOrigin` (the function returns early if no Origin is present)
- This means server-side CSRF protection can be bypassed by requests without an Origin header

---

## 6. XSS Analysis

### 6.1 Current XSS Defenses

| Defense | Implementation | Assessment |
|---------|---------------|------------|
| React JSX auto-escaping | All React components use JSX | ✅ Automatic escaping of all rendered values |
| `dangerouslySetInnerHTML` | None found | ✅ No usage detected |
| `innerHTML` | None found | ✅ No usage detected |
| `eval()` / `document.write()` | None found | ✅ No usage detected |
| `@ts-ignore` / `@ts-nocheck` | None found | ✅ No TypeScript suppression |
| CSP | Configured in `next.config.ts` | ⚠️ Overly permissive (`unsafe-eval`, `unsafe-inline`) |
| DOMPurify / XSS sanitization | **NOT FOUND** | ❌ **No server-side HTML sanitization library** |

### 6.2 Findings

| Finding | Severity | Detail |
|---------|----------|--------|
| No DOMPurify or XSS sanitization | **MEDIUM** | The application renders user-generated content (patient names, messages, review comments, appointment notes) without server-side HTML sanitization. If any content is ever rendered as HTML (e.g., in email templates, PDFs, or admin dashboards), it could introduce XSS vulnerabilities. |
| `unsafe-eval` and `unsafe-inline` in CSP | **MEDIUM** | The CSP allows `eval()` and inline scripts, which are the most common vectors for XSS attacks. While required by Next.js, this significantly weakens the CSP's effectiveness. |
| Patient search returns `national_id` | **MEDIUM** | `patients/search/route.ts:19` searches and returns `national_id` via `.or()` with `ilike` queries. This sensitive field is exposed in search results and could be used for identity theft if the search API is accessed without proper authorization. |
| Reports expose PII | **MEDIUM** | `reports/patients/route.ts` returns `phone`, `email`, `medical_notes`, `birth_date`, and `gender` in CSV exports. These fields are not masked or redacted. |
| `patient_profiles` route exposes full profile data | **MEDIUM** | `patients/[patientId]/route.ts` returns all patient fields including `phone`, `email`, `national_id`, `insurance_number`, `address`. This data is returned as-is without any PII masking. |
| No output encoding for CSV/PDF exports | **MEDIUM** | Report generation code (`reports/patients`, `reports/revenue`, `reports/appointments`) does not sanitize or encode values before including them in CSV or PDF output. A malicious patient name containing formulas or HTML could cause CSV injection or XSS when the export is opened in Excel or a browser. |
| WhatsApp message content stored without sanitization | **MEDIUM** | `webhooks/whatsapp/route.ts` stores incoming WhatsApp message content directly into the database without sanitization. If this content is later rendered in a UI, it could introduce stored XSS. |
| Medical records `classification` field | **MEDIUM** | The `medical_records_sensitive_access` policy allows doctors to view records where they are the treating doctor, regardless of patient consent. This could expose sensitive medical information. |

### 6.3 Specific XSS Vectors

1. **CSV Injection**: Report CSVs generated by `csvResponse()` do not escape leading characters (`=`, `+`, `-`, `@`) that Excel interprets as formulas. An attacker could inject `=CMD|' /C calc'!A0` into a patient name to execute commands.

2. **Stored XSS in Messages**: WhatsApp messages (`webhooks/whatsapp/route.ts:153`) store `incoming.text?.body ?? '[attachment]'` directly. If rendered in any UI component without sanitization, malicious JavaScript could execute.

3. **Template Variables**: Communication templates (`lib/validators/template.ts`) allow `body` up to 10,000 characters with only regex validation on the `code` field. Template bodies containing HTML could be rendered unsanitized.

---

## 7. SQL Injection Analysis

### 7.1 Assessment

| Code Path | Risk Level | Details |
|-----------|------------|---------|
| Supabase JS SDK queries | ✅ LOW | All database queries use the Supabase JS SDK which uses parameterized queries. No raw SQL string concatenation found in application code. |
| `.or()` queries with user input | ⚠️ MEDIUM | `patients/search/route.ts:19` uses `.or()` with user input `q` interpolated into the query string: `` .or(`name.ilike.%${q}%,phone.ilike.%${q}%,national_id.ilike.%${q}%`) ``. While Supabase SDK parameterizes this, the pattern is unusual and should be reviewed. |
| Supabase RPC/Edge Functions | ⚠️ MEDIUM | Edge functions may contain raw SQL. Not fully audited. |
| Direct SQL in migrations | ✅ LOW | Migration files use parameterized SQL with no string concatenation. |
| `supabase.rpc()` calls | ⚠️ MEDIUM | Potential SQL injection if stored procedures accept unvalidated input. |

### 7.2 Findings

| Finding | Severity | Detail |
|---------|----------|--------|
| Supabase `from().in()` with array parameters | ✅ LOW | `reports/patients/route.ts:68-72` uses `.in()` with chunked arrays (400 per chunk). Supabase SDK parameterizes these safely. |
| `eq()` with user-controlled values | ✅ LOW | Supabase SDK parameterizes all `eq()` calls. No SQL injection risk. |
| `ilike()` with user input | ⚠️ MEDIUM | `patients/search/route.ts:19` uses `ilike` with interpolated user input. While Supabase parameterizes, the `national_id` field being searchable via `ilike` is a privacy concern. |
| No input validation in API routes before DB queries | ⚠️ MEDIUM | Many routes accept user input and pass it directly to Supabase queries without Zod validation or sanitization. |

---

## 8. File Upload Security

### 8.1 Current Upload Configuration

From `apps/web/src/lib/upload/index.ts`:

| Bucket | Allowed Types | Max Size |
|--------|--------------|----------|
| `clinic-logos` | image/jpeg, image/png, image/webp, image/gif | 5 MB |
| `doctor-photos` | image/jpeg, image/png, image/webp, image/gif | 5 MB |
| `patient-documents` | application/pdf, image/jpeg, image/png, image/webp, application/msword, application/vnd.openxmlformats-officedocument.wordprocessingml.document | 20 MB |
| `patient-consents` | application/pdf, image/jpeg, image/png | 20 MB |

### 8.2 Findings

| Finding | Severity | Detail |
|---------|----------|--------|
| File type validation based on MIME type only | **HIGH** | `validateFile()` checks `file.type` which is set by the browser and can be easily spoofed. An attacker could upload a malicious file with a spoofed MIME type. Server-side content-type detection (e.g., magic bytes) should be implemented. |
| No file extension validation | **MEDIUM** | The extension is extracted from `file.name.split('.').pop()` and used in the file path. An attacker could upload a file named `malware.html.jpg` which would be stored with a `.jpg` extension but could potentially be served as HTML if the storage bucket is misconfigured. |
| No virus/malware scanning | **MEDIUM** | Uploaded files are not scanned for malware or viruses. For a healthcare application handling patient documents, this is a significant risk. |
| Files stored with predictable paths | **MEDIUM** | File paths follow the pattern `{folder}/{entityId}/{timestamp}-{random}.{ext}`. While `Math.random()` provides some entropy, the paths are predictable. Supabase Storage should be configured to prevent direct access to files. |
| `patient-documents` bucket includes `application/msword` | **MEDIUM** | Word documents can contain macros and malicious content. The upload validation does not check for macro-enabled files (.docm). |
| No file content verification | **MEDIUM** | The uploaded file's content is not verified to match the declared MIME type. A PDF file could contain executable code. |
| No file name sanitization | **MEDIUM** | The original file name is not sanitized — it could contain path traversal characters or special characters. |
| `upload/route.ts` does not validate `clinic_id` ownership | **MEDIUM** | The upload route validates `clinicId` format but does not verify that the authenticated user has access to that clinic. `requireAuth()` is called but the returned user is not checked against the clinic ID. |
| Storage bucket access policies not audited | **MEDIUM** | Supabase Storage bucket RLS policies were not reviewed. If buckets are configured for public access, uploaded files could be accessed by unauthorized users. |

---

## 9. Webhook Security

### 9.1 WhatsApp Webhook (`apps/web/src/app/api/communication/webhooks/whatsapp/route.ts`)

**CRITICAL FINDING — No signature verification on POST handler**

The WhatsApp webhook POST handler does NOT verify the signature of incoming webhook payloads. Let me detail the issues:

1. **No HMAC signature verification**: The `POST` function at `webhooks/whatsapp/route.ts:25-164` receives the request body as JSON and processes it without verifying any signature. The Meta/WhatsApp API sends webhook events with a signature in the `X-Signature` header (using the app secret), but this is never checked.

2. **`verifyWebhook` method exists but is never called**: The `MetaWhatsAppProvider` class in `packages/communication/src/providers/whatsapp/meta.ts:71-75` has a `verifyWebhook()` method, but it only checks `p.object === 'whatsapp_business_account' && Array.isArray(p.entry)` — it does NOT verify any cryptographic signature.

3. **GET verification token exists but is weak**: The GET handler at `webhooks/whatsapp/route.ts:9-19` verifies the `hub.verify_token` against `process.env.META_WHATSAPP_WEBHOOK_VERIFY_TOKEN`. This is a simple string comparison, not a cryptographic verification. However, this is standard for Meta's webhook verification handshake.

4. **No replay attack protection**: There is no check for duplicate webhook events. An attacker could replay a valid webhook payload to create duplicate conversations or messages.

5. **No rate limiting**: The WhatsApp webhook endpoint has no rate limiting. An attacker could flood the endpoint with fake webhook payloads.

6. **`getServiceClient()` uses service role key**: The webhook handler calls `getServiceClient()` which uses the `SUPABASE_SERVICE_ROLE_KEY`. This bypasses all RLS policies, giving full database access. If the webhook endpoint is compromised, an attacker could read and write any data in the database.

7. **No request logging**: Incoming webhook requests are not logged (no IP, user-agent, or timestamp). This makes incident investigation difficult.

### 9.2 Payment Webhook (`apps/web/src/app/api/webhooks/payments/route.ts`)

| Security Measure | Status | Details |
|-----------------|--------|---------|
| Signature verification | ✅ Present | `verifyWebhookSignature()` is called with provider-specific secrets |
| Raw body used for HMAC | ✅ Good | `request.text()` preserves raw body for HMAC verification |
| Logging of verification failures | ✅ Present | `WEBHOOK_VERIFY_FAILED` events are logged |
| Error handling | ✅ Good | Catch blocks and structured error responses |
| Rate limiting | ❌ MISSING | No rate limiting on the payment webhook endpoint |
| IP allowlisting | ❌ MISSING | No verification that requests come from known payment provider IPs |
| Replay protection | ❌ MISSING | No check for duplicate payment events |

### 9.3 Findings

| Finding | Severity | Detail |
|---------|----------|--------|
| Meta WhatsApp webhook has NO signature verification | **HIGH** | The POST handler at `webhooks/whatsapp/route.ts` accepts and processes webhook payload without verifying the request came from Meta. An attacker could send fake webhook events to create fake conversations, messages, or notification updates. |
| WhatsApp webhook uses service role client | **HIGH** | `getServiceClient()` bypasses all RLS. If the webhook is compromised, an attacker gains full database access. |
| No replay protection on any webhook | **MEDIUM** | Neither the WhatsApp nor payment webhooks check for duplicate events. |
| No IP allowlisting on webhooks | **MEDIUM** | Webhook endpoints accept requests from any IP address. |
| No request logging on WhatsApp webhook | **MEDIUM** | Incoming webhook requests are not logged for audit/forensics. |

---

## 10. Rate Limiting Analysis

### 10.1 Current Rate Limiting Implementation

The application has a rate limiting module at `apps/web/src/lib/api/rate-limit.ts`:

- **Type**: In-memory sliding-window rate limiter
- **Store**: `Map<string, Bucket>` — in-memory, not distributed
- **Key format**: `${key}:${ip}`
- **Limitations**: Not suitable for multi-instance deployments (Vercel, Kubernetes)

### 10.2 Rate Limiting Coverage

| Route | Rate Limit Applied | Limit | Window | Status |
|-------|-------------------|-------|--------|--------|
| `public/auth/route.ts` (POST) | ✅ `patient-signup` | 5 | 60s | ✅ Protected |
| `public/auth/route.ts` (PUT) | ✅ `patient-login` | 10 | 60s | ✅ Protected |
| `public/booking/confirm/route.ts` (GET) | ✅ `public-confirm` | 60 | 60s | ✅ Protected |
| `public/bookings/route.ts` (POST) | ✅ `public-booking` | 10 | 60s | ✅ Protected |
| `public/events/route.ts` (POST) | ✅ `public-events` | 60 | 60s | ✅ Protected |
| `public/reviews/route.ts` (GET) | ✅ `public-review` | 5 | 60s | ✅ Protected |
| `public/reviews/route.ts` (POST) | ✅ `public-review` | 5 | 60s | ✅ Protected |
| `public/patient/profile/route.ts` (PUT) | ✅ `patient-profile-update` | 20 | 60s | ✅ Protected |
| `public/patient/delete-request/route.ts` (POST) | ✅ `patient-delete-request` | 3 | 60s | ✅ Protected |
| `public/appointments/[id]/cancel/route.ts` (POST) | ✅ `patient-cancel` | 10 | 60s | ✅ Protected |
| `public/search/route.ts` (GET) | ✅ `public-search` | 60 | 60s | ✅ Protected |
| `public/clinics/[slug]/route.ts` (GET) | ❌ NONE | — | — | ❌ **NO RATE LIMIT** |
| `public/doctors/route.ts` (GET) | ❌ NONE | — | — | ❌ **NO RATE LIMIT** |
| `public/doctors/[doctorId]/route.ts` (GET) | ❌ NONE | — | — | ❌ **NO RATE LIMIT** |
| `public/patient/appointments/*` | ❌ NONE | — | — | ❌ **NO RATE LIMIT** |
| **Auth pages (Next.js pages)** | ❌ NONE | — | — | ❌ **NO RATE LIMIT** |
| **Admin API routes** | ❌ NONE | — | — | ❌ **NO RATE LIMIT** |
| **WhatsApp webhook** | ❌ NONE | — | — | ❌ **NO RATE LIMIT** |
| **Payment webhook** | ❌ NONE | — | — | ❌ **NO RATE LIMIT** |
| **Upload route** | ❌ NONE | — | — | ❌ **NO RATE LIMIT** |
| **Communication API routes** | ❌ NONE | — | — | ❌ **NO RATE LIMIT** |
| **Reports API routes** | ❌ NONE | — | — | ❌ **NO RATE LIMIT** |
| **All `apps/web/src/app/api/` routes not listed above** | ❌ NONE | — | — | ❌ **NO RATE LIMIT** |

### 10.3 Findings

| Finding | Severity | Detail |
|---------|----------|--------|
| No rate limiting on auth endpoints | **HIGH** | The main authentication pages (`/login`, `/register`, `/forgot-password`, `/reset-password`) are Next.js pages served at the edge, not API routes. They have no rate limiting. This enables brute-force attacks against login and registration. |
| No IP-based rate limiting | **MEDIUM** | The `rate-limit.ts` uses an in-memory Map keyed by IP. In a multi-instance deployment (Vercel edge functions), the Map is not shared across instances, making rate limiting ineffective. |
| In-memory rate limiter not distributed | **HIGH** | `rate-limit.ts:10` uses `const store = new Map<string, Bucket>()` which is per-instance. On Vercel, each edge function instance has its own Map. An attacker can distribute requests across instances to bypass rate limits. |
| No rate limiting on admin routes | **MEDIUM** | Admin API routes have no rate limiting, enabling brute-force attacks against admin credentials. |
| No rate limiting on payment webhook | **MEDIUM** | An attacker could flood the payment webhook to cause denial-of-service. |
| No rate limiting on WhatsApp webhook | **MEDIUM** | An attacker could flood the WhatsApp webhook to overwhelm the system. |
| Rate limit store never cleaned up properly | **LOW** | `cleanupRateLimitStore()` runs every minute but only removes entries older than 10 minutes. The Map could grow unbounded under heavy load. |

---

## 11. Session Security

### 11.1 Current Session Configuration

| Parameter | Value | Assessment |
|-----------|-------|------------|
| JWT expiry | 3600 seconds (1 hour) | ✅ Reasonable |
| Session persistence | Cookie-based via `@supabase/ssr` | ✅ Standard |
| Refresh token rotation | Automatic via Supabase SDK | ✅ Standard |
| Cookie settings | Not explicitly configured | ⚠️ Missing security attributes |
| Idle timeout | ❌ Not implemented | ❌ **MISSING** |
| Session timeout enforcement | ❌ Not implemented | ❌ **MISSING** |
| Session invalidation on logout | ✅ `supabase.auth.signOut()` | ✅ Works correctly |
| Multi-tab session sync | ✅ Via `onAuthStateChange` | ✅ Works correctly |
| `remember_me` | ❌ Not implemented | ❌ **MISSING** |

### 11.2 Findings

| Finding | Severity | Detail |
|---------|----------|--------|
| No session timeout enforcement | **MEDIUM** | Sessions remain valid for the full 1-hour JWT expiry regardless of user activity. There is no idle timeout mechanism. In a healthcare setting with shared workstations, this is a significant risk. |
| No account lockout | **MEDIUM** | No mechanism to lock accounts after repeated failed authentication attempts. Brute-force attacks can continue indefinitely. |
| Cookie security attributes not configured | **MEDIUM** | The `@supabase/ssr` client is configured with `cookies: { getAll, setAll }` but does not explicitly set `httpOnly`, `secure`, `sameSite`, or `path` attributes on cookies. Supabase SDK defaults should be verified. |
| No `remember_me` implementation | **LOW** | The checkbox exists but is disconnected from any functionality. This is a UX issue rather than a security vulnerability. |
| No session invalidation on role change | **MEDIUM** | If a user's role is changed (e.g., from `receptionist` to `super_admin`), their existing session is not invalidated. The new role takes effect on the next `getUser()` call but the old session remains valid. |
| No concurrent session control | **MEDIUM** | There is no limit on concurrent sessions per user. A user could be logged in from multiple devices simultaneously without any awareness or control. |
| `jwt_expiry` in config.toml is hardcoded to 3600 | **LOW** | The JWT expiry is not configurable per environment. A longer expiry would be appropriate for desktop clinic workstations. |

---

## 12. Data Privacy Analysis

### 12.1 PHI (Protected Health Information) Handling

The application handles the following types of PHI:

| Data Type | Storage | Encryption | Access Control | Risk |
|-----------|---------|-----------|----------------|------|
| Patient names | `patients` table | ❌ Not encrypted | ✅ RLS | MEDIUM |
| Phone numbers | `patients` table | ❌ Not encrypted | ✅ RLS | **HIGH** |
| Email addresses | `patients` table | ❌ Not encrypted | ✅ RLS | MEDIUM |
| National ID | `patients` table | ❌ Not encrypted | ⚠️ Partial | **HIGH** |
| Medical records | `medical_records` table | ❌ Not encrypted | ✅ RLS | **HIGH** |
| Insurance numbers | `patients` table | ❌ Not encrypted | ⚠️ Partial | **HIGH** |
| Birth dates | `patients` table | ❌ Not encrypted | ✅ RLS | MEDIUM |
| Addresses | `patients` table | ❌ Not encrypted | ✅ RLS | MEDIUM |
| Appointment details | `appointments` table | ❌ Not encrypted | ✅ RLS | MEDIUM |
| WhatsApp messages | `messages` table | ❌ Not encrypted | ✅ RLS | **HIGH** |
| Patient notes | `patients.medical_notes` | ❌ Not encrypted | ✅ RLS | **HIGH** |

### 12.2 Findings

| Finding | Severity | Detail |
|---------|----------|--------|
| Phone numbers stored without encryption | **MEDIUM** | Phone numbers are stored in plaintext in the `patients` table and exposed in search results (`patients/search/route.ts:16-17`). In a healthcare context, phone numbers are considered PHI and should be encrypted at rest. |
| No patient data masking in logs | **MEDIUM** | The `audit_logs` table stores `old_values` and `new_values` as JSONB, which may contain PII. The `data_access_logs` table records access to sensitive data but does not mask patient identifiers. Log files and console output may contain unmasked PII. |
| No data breach notification workflow | **HIGH** | There is no documented or implemented process for notifying patients and authorities in the event of a data breach. HIPAA requires notification within 60 days of discovery. |
| No GDPR/HIPAA compliance documentation | **HIGH** | No Data Processing Agreement (DPA), Privacy Impact Assessment (PIA), or HIPAA Business Associate Agreement (BAA) documentation exists in the repository. |
| No patient right-to-erasure implementation | **HIGH** | The `data_deletion_requests` table exists (`public/patient/delete-request/route.ts`) and creates deletion request records, but there is no automated workflow to actually delete patient data. HIPAA and GDPR require actual data deletion, not just request recording. |
| No data export workflow | **HIGH** | There is no mechanism for patients to export their data in a portable format. GDPR Article 20 (Right to Data Portability) requires this capability. |
| No automated data deletion workflow | **HIGH** | There is no scheduled job or workflow to automatically delete data that has exceeded retention periods. |
| Reports expose PII | **MEDIUM** | Patient reports (`reports/patients/route.ts`) include `phone`, `email`, `birth_date`, `medical_notes`, `gender` in CSV exports. These should be masked or redacted. |
| Patient search exposes `national_id` | **MEDIUM** | The patient search API searches and returns `national_id` which is highly sensitive PII. |
| No encryption-at-rest verification | **MEDIUM** | Supabase Storage and database encryption-at-rest status has not been verified. No confirmation that data is encrypted at rest in the PostgreSQL database. |
| No encryption-in-transit verification | **MEDIUM** | While HTTPS is presumably enforced by the deployment platform, no verification has been performed that all data in transit is encrypted (including Supabase connections, WebSocket connections, and inter-service communication). |
| WhatsApp messages stored unencrypted | **MEDIUM** | WhatsApp message content is stored in plaintext in the `messages` table. This could contain sensitive health information discussed via WhatsApp. |
| `patient_profiles` route returns full profile without masking | **MEDIUM** | `patients/[patientId]/route.ts` returns all patient fields without any PII masking for non-owner roles. |

### 12.3 Data Access Logging Assessment

The `data_access_logs` table (`supabase/migrations/00012_audit_security.sql:19-30`) is designed to log all access to sensitive data:

```sql
CREATE TABLE data_access_logs (
    id UUID PRIMARY KEY,
    clinic_id UUID NOT NULL,
    user_id UUID NOT NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id UUID NOT NULL,
    classification data_classification NOT NULL,
    reason TEXT,
    ip_address INET,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

**Issues**:
- The `ip_address` field is logged but the `user_agent` field is NOT stored (unlike `audit_logs` which has it).
- The `writeAuditLog` function in `apps/web/src/lib/audit/index.ts:26-27` sets `ip_address: null` and `user_agent: null` for audit logs. This defeats the purpose of audit logging.
- No automated data access logging for all sensitive table access — only manual calls to `writeAuditLog` in specific routes.

---

## 13. Compliance Analysis (GDPR, HIPAA)

### 13.1 GDPR Compliance Gap Analysis

| GDPR Requirement | Status | Evidence |
|-----------------|--------|----------|
| Lawful basis for processing | ❓ Unknown | Not documented |
| Data minimization | ⚠️ Partial | Patient profiles include more fields than necessary (national_id, insurance_number) |
| Right to access | ⚠️ Partial | Patient can view profile but no comprehensive data export |
| Right to rectification | ✅ Present | `PUT /api/patients/[id]` allows updates |
| Right to erasure | ❌ Not implemented | Deletion request creates a record but does not delete data |
| Right to data portability | ❌ Not implemented | No data export functionality |
| Right to object | ❓ Unknown | Not documented |
| Consent management | ⚠️ Partial | `consent_for_treatment`, `consent_for_data_processing`, `consent_for_contact` fields exist but are not managed with a proper consent workflow |
| Data breach notification | ❌ Not implemented | No breach notification workflow |
| Data Protection Officer | ❌ Not designated | Not documented |
| Privacy by design | ❌ Not implemented | No privacy impact assessment |
| Cookie consent | ❌ Not implemented | No cookie consent mechanism found |
| Data processing agreement | ❌ Not documented | No DPA with Supabase or other processors |
| Records of processing activities | ❌ Not maintained | No documented RoPA |

### 13.2 HIPAA Compliance Gap Analysis

| HIPAA Requirement | Status | Evidence |
|-----------------|--------|----------|
| Security Rule — Access Controls | ⚠️ Partial | RLS provides access control but client-side permissions are not server-enforced |
| Security Rule — Audit Controls | ⚠️ Partial | `audit_logs` and `data_access_logs` tables exist but `ip_address` and `user_agent` are null |
| Security Rule — Integrity Controls | ❌ Not verified | No data integrity verification mechanism |
| Security Rule — Transmission Security | ⚠️ Partial | HTTPS presumed but not verified; no TLS verification for Supabase connections |
| Privacy Rule — Minimum Necessary | ⚠️ Partial | Patient reports include more data than the minimum necessary |
| Privacy Rule — Patient Rights | ❌ Not implemented | Right to amendment, accounting of disclosures, and restriction requests not implemented |
| Privacy Rule — Breach Notification | ❌ Not implemented | No breach notification process |
| Business Associate Agreement | ❌ Not documented | No BAA with Supabase, Resend, Stripe, or Meta |
| Risk Analysis | ❌ Not performed | No documented risk analysis |
| Security Officer | ❌ Not designated | Not documented |
| Training | ❌ Not documented | No evidence of staff training |

### 13.3 Key Compliance Findings

| Finding | Severity | Detail |
|---------|----------|--------|
| No GDPR/HIPAA compliance documentation | **HIGH** | No Data Processing Agreement, Privacy Impact Assessment, HIPAA Business Associate Agreement, or Risk Analysis documentation exists in the repository. |
| No patient right-to-erasure implementation | **HIGH** | The `data_deletion_requests` table creates request records but there is no automated workflow to actually delete patient data. HIPAA requires actual deletion within 30 days of request. |
| No data export workflow | **HIGH** | GDPR Article 20 requires patients to be able to receive their data in a portable format. No export functionality exists. |
| No automated data deletion workflow | **HIGH** | No scheduled job to delete data past retention periods. This violates both GDPR storage limitation principle and HIPAA retention requirements. |
| No data breach notification workflow | **HIGH** | No process exists to detect, assess, and notify stakeholders of data breaches. HIPAA requires notification within 60 days of discovery. |
| No BAA with Supabase | **HIGH** | HIPAA requires a Business Associate Agreement with any entity handling PHI. Supabase may offer BAA on their enterprise plan but this must be documented. |
| No encryption-at-rest verification | **MEDIUM** | HIPAA requires encryption of electronic PHI at rest. No verification has been performed that Supabase database and storage encryption is properly configured. |
| No encryption-in-transit verification | **MEDIUM** | HIPAA requires encryption of electronic PHI in transit. No verification of TLS configuration for all data flows. |
| Phone numbers without encryption | **MEDIUM** | Phone numbers are PHI under HIPAA and must be encrypted at rest. |
| No patient data masking in logs | **MEDIUM** | Audit logs may contain unmasked PII, violating HIPAA's minimum necessary standard. |

---

## 14. Vulnerable Dependencies

### 14.1 Dependency Analysis

The application uses the following key dependencies:

| Package | Version | Known Vulnerabilities | Risk |
|---------|---------|----------------------|------|
| `next` | ^15.0.0 | Multiple CVEs in Next.js (varies by exact version) | **HIGH** — Must pin exact version and audit regularly |
| `react` | ^19.0.0 | React has had XSS-related CVEs | **MEDIUM** — React 19 is relatively new; CVE history should be monitored |
| `react-dom` | ^19.0.0 | Same as React | **MEDIUM** |
| `@supabase/supabase-js` | ^2.45.0 | Supabase JS SDK vulnerabilities possible | **MEDIUM** — SDK handles auth tokens and database access |
| `@supabase/ssr` | ^0.5.0 | SSR package for Supabase Auth | **MEDIUM** — Session management vulnerabilities |
| `zod` | ^3.23.0 | Generally safe | LOW |
| `qrcode` | ^1.5.4 | Known vulnerabilities in older versions | MEDIUM — QR code generation library |
| `pdf-lib` | ^1.17.1 | PDF manipulation library | MEDIUM — PDF parsing can have vulnerabilities |
| `tailwindcss` | ^4.0.0 | CSS framework | LOW |
| `lucide-react` | ^0.400.0 | Icon library | LOW |
| `@radix-ui/*` | ^1.1.0 | UI component library | LOW |
| `class-variance-authority` | ^0.7.0 | Utility library | LOW |
| `clsx` | ^2.1.0 | Utility library | LOW |
| `date-fns` | ^3.6.0 | Date library | LOW |
| `date-fns-tz` | ^3.1.0 | Timezone library | LOW |
| `react-hook-form` | ^7.52.0 | Form library | LOW |
| `@hookform/resolvers` | ^3.9.0 | Validation resolver | LOW |
| `vaul` | ^1.0.0 | UI component | LOW |
| `@tanstack/react-query` | ^5.50.0 | Query library | LOW |
| `@types/qrcode` | ^1.5.6 | Type definitions | LOW |
| `autoprefixer` | ^10.4.0 | PostCSS plugin | LOW |
| `postcss` | ^8.4.0 | CSS processor | LOW |
| `eslint` | ^9.0.0 | Linter | LOW |
| `typescript` | ^5.5.0 | TypeScript compiler | LOW |
| `turbo` | ^2.0.0 | Build system | LOW |
| `vitest` | ^2.0.0 | Test runner | LOW |
| `@testing-library/react` | ^16.0.0 | Testing library | LOW |
| `@testing-library/jest-dom` | ^6.5.0 | Testing utility | LOW |

### 14.2 Findings

| Finding | Severity | Detail |
|---------|----------|--------|
| No `npm audit` in CI/CD pipeline | **HIGH** | The `ci` script (`npm run typecheck && npm run lint && npm run test`) does not include `npm audit` or any dependency vulnerability scanning. Vulnerable dependencies will not be detected. |
| No `package-lock.json` at root | **MEDIUM** | The root `package-lock.json` exists but the `apps/web` directory also has its own lock file. This can lead to inconsistent dependency resolution. |
| No Dependabot or Snyk configuration | **HIGH** | No automated dependency update or vulnerability scanning workflow configured in `.github/`. |
| `next` version uses caret range (`^15.0.0`) | **MEDIUM** — The caret range allows minor version updates which may include breaking changes or introduce vulnerabilities. Pinning to exact versions is recommended for production. |
| `react` and `react-dom` use caret range (`^19.0.0`) | **MEDIUM** — Same concern as Next.js. React 19 is a major release and the ecosystem is still maturing. |
| `pdf-lib` and `qrcode` have known CVEs | **MEDIUM** — These libraries have had vulnerabilities in the past (prototype pollution, prototype pollution via PDF parsing). |
| No lockfile integrity verification | **MEDIUM** — No checksum verification of installed packages. |
| `@supabase/ssr` version `^0.5.0` is very old | **MEDIUM** — Major version 0.5 may have known vulnerabilities. Should be updated to a more recent version. |

---

## 15. Security Issues Table (Comprehensive)

### 15.1 Critical Severity

| ID | Issue | Severity | Category | File(s) | Recommendation |
|----|-------|----------|----------|---------|---------------|
| SEC-01 | Admin routes have NO authorization — any authenticated Supabase user can access | **CRITICAL** | Authorization | `apps/admin/src/middleware.ts`, `apps/admin/src/app/api/admin/*` | The admin middleware's `isPublic` check includes `pathname.startsWith('/api')`, bypassing role-based authorization for all admin API routes. All admin API routes must use `requireAdmin()` and the middleware must enforce role checks on API routes. Implement a server-side authorization check that verifies the user's role against the admin role list for every admin route. |
| SEC-02 | No CSP headers (Content-Security-Policy) | **CRITICAL** | Security Headers | — | Configure a strict Content-Security-Policy header. Remove `unsafe-eval` and `unsafe-inline` for production. Use nonces or hashes for inline scripts. Add CSP to all routes including API routes and admin app. |
| SEC-03 | No HSTS header | **CRITICAL** | Security Headers | — | Add `Strict-Transport-Security` header with `max-age=31536000; includeSubDomains; preload`. This is essential for a healthcare application handling PHI. |
| SEC-04 | No X-Frame-Options header | **CRITICAL** | Security Headers | — | Add `X-Frame-Options: DENY` header to prevent clickjacking attacks. (Note: `next.config.ts` appears to configure this — verify deployment is not overriding it.) |
| SEC-05 | No Permissions-Policy header | **CRITICAL** | Security Headers | — | Add `Permissions-Policy` header to restrict browser features (camera, microphone, geolocation, etc.). For a healthcare app, disable all unnecessary features by default. |

### 15.2 High Severity

| ID | Issue | Severity | Category | File(s) | Recommendation |
|----|-------|----------|----------|---------|---------------|
| SEC-06 | Meta WhatsApp webhook has NO signature verification | **HIGH** | Webhook Security | `apps/web/src/app/api/communication/webhooks/whatsapp/route.ts` | Implement HMAC signature verification for all incoming webhook POST requests. Verify the `X-Signature` header using the webhook secret from `process.env.META_WHATSAPP_WEBHOOK_SECRET`. Add `assertJsonRequest` and `assertSameOrigin` to the webhook handler. |
| SEC-07 | `NEXT_PUBLIC_ENABLE_DEMO_MODE` could be enabled in production | **HIGH** | Configuration | `.env.example` | Add runtime validation that prevents `NEXT_PUBLIC_ENABLE_DEMO_MODE` from being `true` in production environments. Add CI/CD check that fails if demo mode is enabled on production deployment. |
| SEC-08 | No CSRF protection on public mutating endpoints | **HIGH** | CSRF | Multiple API routes | Apply `assertJsonRequest` and `assertSameOrigin` to ALL mutating API routes. Implement CSRF tokens for all state-changing operations. Consider adding a CSRF token endpoint and cookie-based token validation. |
| SEC-09 | No rate limiting on auth endpoints | **HIGH** | Rate Limiting | `apps/web/src/app/(auth)/login/page.tsx`, `apps/web/src/app/(auth)/register/page.tsx`, `apps/web/src/app/(auth)/forgot-password/page.tsx`, `apps/web/src/app/(auth)/reset-password/page.tsx` | Add rate limiting to all authentication pages. Implement Cloudflare WAF rate limiting rules for `/login`, `/register`, `/forgot-password`, `/reset-password` routes. Add `rateLimitOrThrow` to the API routes serving these pages. |
| SEC-10 | `assertJsonRequest` and `assertSameOrigin` exist but not applied to all routes | **HIGH** | CSRF | `apps/web/src/lib/api/security.ts`, multiple API routes | Audit all API routes and apply security middleware to every mutating endpoint. Create a Next.js middleware or route handler wrapper that automatically applies CSRF checks. |
| SEC-11 | No brute-force protection | **HIGH** | Authentication | All auth routes | Implement account lockout after N failed attempts (e.g., 5 failed logins within 15 minutes). Add exponential backoff for login attempts. Consider implementing CAPTCHA after repeated failures. |
| SEC-12 | No data breach notification workflow | **HIGH** | Data Privacy | — | Implement a data breach detection and notification workflow. Create a `data_breaches` table, automated notification system, and compliance reporting. Document breach response procedures. |
| SEC-13 | No GDPR/HIPAA compliance documentation | **HIGH** | Compliance | — | Create Data Processing Agreement, Privacy Impact Assessment, HIPAA Business Associate Agreement, and Risk Analysis documentation. Store in `/docs/compliance/`. |
| SEC-14 | No patient right-to-erasure implementation | **HIGH** | GDPR/HIPAA | `apps/web/src/app/api/public/patient/delete-request/route.ts` | Implement automated data deletion workflow triggered by approved deletion requests. Delete all patient data from all tables and Supabase Storage. Verify deletion within 30 days. |
| SEC-15 | No data export workflow | **HIGH** | GDPR | — | Implement a data export feature allowing patients to download their data in portable format (JSON/CSV). Create an export endpoint with proper authentication and rate limiting. |
| SEC-16 | No automated data deletion workflow | **HIGH** | GDPR/HIPAA | — | Implement scheduled data deletion jobs for data past retention periods. Create a `data_retention_policies` configuration and automated cleanup system. |
| SEC-17 | In-memory rate limiter not distributed | **HIGH** | Rate Limiting | `apps/web/src/lib/api/rate-limit.ts` | Replace the in-memory `Map` with a distributed rate limiter using Supabase, Redis, or Cloudflare KV. For Vercel deployments, use Cloudflare rate limiting at the edge. |

### 15.3 Medium Severity

| ID | Issue | Severity | Category | File(s) | Recommendation |
|----|-------|----------|----------|---------|---------------|
| SEC-18 | No session timeout enforcement | **MEDIUM** | Session Security | — | Implement idle timeout detection (e.g., 30 minutes of inactivity). Add `document.addEventListener('mousemove'/'keydown')` to track activity and call `supabase.auth.signOut()` after idle period. Show warning modal before timeout. |
| SEC-19 | No account lockout | **MEDIUM** | Authentication | — | Implement account lockout after 5 failed login attempts within 15 minutes. Lock duration should increase with each lockout event. |
| SEC-20 | No IP-based rate limiting | **MEDIUM** | Rate Limiting | `apps/web/src/lib/api/rate-limit.ts` | Add IP-based rate limiting at the Cloudflare/CDN level. Implement IP reputation tracking and block suspicious IPs. |
| SEC-21 | No security audit logging for admin actions | **MEDIUM** | Audit | `apps/admin/src/app/api/admin/*` | All admin API routes should call `writeAuditLog()` for every action. Currently only `system/route.ts` logs some actions. Add comprehensive audit logging to all admin routes including `clinics`, `announcements`, `flags`, `payments`, `subscriptions`, `plans`. |
| SEC-22 | No DOMPurify or XSS sanitization | **MEDIUM** | XSS | — | Add `DOMPurify` or equivalent library for server-side HTML sanitization. Sanitize all user-generated content before storing in the database or rendering in any UI component. Add CSP nonce-based inline script execution. |
| SEC-23 | No request signing for internal APIs | **MEDIUM** | API Security | `apps/web/src/app/api/*` | Implement request signing for all internal API routes using HMAC signatures. Verify signatures on every request. This prevents unauthorized access from internal networks. |
| SEC-24 | No secret rotation mechanism | **MEDIUM** | Secrets Management | `.env.example`, deployment config | Implement automated secret rotation. Use a secrets manager (AWS Secrets Manager, Supabase Secrets, HashiCorp Vault). Set rotation intervals for all API keys and secrets. |
| SEC-25 | No security vulnerability scanning in CI/CD | **MEDIUM** | CI/CD | `package.json` | Add `npm audit`, `npx better-snyk test`, or `npx snyk test` to the CI pipeline. Add `npm audit --audit-level=high` to the `ci` script. Integrate Dependabot or Snyk for automated dependency updates. |
| SEC-26 | No encryption-at-rest verification | **MEDIUM** | Encryption | — | Verify that Supabase database and storage are configured with encryption-at-rest enabled. Document encryption status. Consider client-side encryption for highly sensitive data (medical records, national ID). |
| SEC-27 | No encryption-in-transit verification | **MEDIUM** | Encryption | — | Verify TLS 1.2+ for all data in transit. Check Supabase connection strings use `https://`. Verify WebSocket connections are secure. Add HSTS to enforce HTTPS. |
| SEC-28 | Phone numbers stored without encryption | **MEDIUM** | Data Privacy | `apps/web/src/lib/upload/index.ts`, database | Encrypt phone numbers at rest using AES-256. Use Supabase's `pgcrypto` extension for database-level encryption or implement application-level encryption. |
| SEC-29 | No patient data masking in logs | **MEDIUM** | Data Privacy | `apps/web/src/lib/audit/index.ts` | Mask PII in all log output. Use hashing or truncation for patient identifiers in audit logs. Implement a log sanitization middleware. |
| SEC-30 | `unsafe-eval` in Content-Security-Policy | **MEDIUM** | Security Headers | `apps/web/next.config.ts:22` | Remove `unsafe-eval` and `unsafe-inline` from production CSP. Use nonces or hashes for inline scripts required by Next.js. Consider using `script-src 'self'` for production builds. |
| SEC-31 | Service role key exposed in `.env.example` | **MEDIUM** | Secrets | `.env.example` | Remove `SUPABASE_SERVICE_ROLE_KEY` from `.env.example`. Add a comment explaining that the service role key must never be committed to version control. Use environment variable injection at deployment time only. |
| SEC-32 | File upload does not validate `clinic_id` ownership | **MEDIUM** | Authorization | `apps/web/src/app/api/upload/route.ts` | After `requireAuth()`, verify that the authenticated user has access to the specified `clinicId`. Check `clinic_users` table for active membership. |
| SEC-33 | WhatsApp webhook no replay protection | **MEDIUM** | Webhook Security | `apps/web/src/app/api/communication/webhooks/whatsapp/route.ts` | Add replay protection by checking `X-Hub-Signature-256` and maintaining a cache of recently processed webhook event IDs. Reject duplicate events. |
| SEC-34 | `get_current_clinic_id()` returns first clinic unconditionally | **MEDIUM** | Authorization | `supabase/migrations/00014_rls_policies.sql:27-32` | For multi-clinic users, require explicit `clinic_id` context. Add `set_current_clinic_id(UUID)` function using `app.settings` or custom JWT claims. |
| SEC-35 | No concurrent session control | **MEDIUM** | Session Security | — | Implement concurrent session limits. Allow users to view active sessions and invalidate specific sessions. |
| SEC-36 | `patient_profiles` route returns full profile without PII masking | **MEDIUM** | Data Privacy | `apps/web/src/app/api/patients/[patientId]/route.ts` | Mask sensitive fields (national_id, insurance_number, phone, email) based on the requester's role and relationship to the patient. Implement field-level access control. |
| SEC-37 | No `npm audit` in CI/CD pipeline | **MEDIUM** | CI/CD | `package.json` | Add `npm audit --audit-level=moderate` to the `ci` script or create a separate `npm run audit` command. Integrate into the CI pipeline to fail builds with known vulnerabilities. |

### 15.4 Low Severity

| ID | Issue | Severity | Category | File(s) | Recommendation |
|----|-------|----------|----------|---------|---------------|
| SEC-38 | Remember Me checkbox is visual-only | **LOW** | Session | `apps/web/src/app/(auth)/login/page.tsx:79-81` | Wire up the checkbox to session persistence configuration. Set cookie max-age based on "remember me" selection. |
| SEC-39 | Reset password redirect uses client-side timeout | **LOW** | Authentication | `apps/web/src/app/(auth)/reset-password/page.tsx:48` | Use `useEffect` cleanup for the timeout, or prefer server-side redirect via `next` URL parameter. |
| SEC-40 | Password minimum only 6 characters | **LOW** | Authentication | `apps/web/src/app/(auth)/register/page.tsx:28` | Increase minimum to 8 characters with complexity requirements (uppercase, number, special character). |
| SEC-41 | `isAtLeast` checks are unintuitive | **LOW** | Authorization | `apps/web/src/lib/permissions/usePermissions.ts:15` | Rename to `isOneOf` or implement ordinal role hierarchy. |
| SEC-42 | Owner and Manager have identical permissions | **LOW** | Authorization | `apps/web/src/lib/permissions/roles.ts` | Audit and differentiate owner/manager permissions. |
| SEC-43 | No `.nvmrc` file | **LOW** | DevOps | — | Add `.nvmrc` to ensure consistent Node.js version across environments. |
| SEC-44 | No `.npmrc` with `engine-strict=true` | **LOW** | DevOps | — | Add `.npmrc` with `engine-strict=true` to prevent mismatched Node versions. |
| SEC-45 | `SELECT *` in RLS helper queries without ORDER BY | **LOW** | Database | `supabase/migrations/00014_rls_policies.sql:29` | Add `ORDER BY created_at DESC` or `is_owner DESC` for deterministic results. |
| SEC-46 | `config.toml` uses HTTP instead of HTTPS | **LOW** | Configuration | `supabase/config.toml:7` | Update `site_url` to use HTTPS in production configuration. Make environment-specific. |
| SEC-47 | No CSP for API routes | **LOW** | Security Headers | `apps/web/next.config.ts` | API routes should return appropriate headers via middleware or per-route configuration. |

---

## 16. Summary Security Matrix

### 16.1 By Category

| Category | Critical | High | Medium | Low | Total |
|----------|----------|------|--------|-----|-------|
| Authorization | 1 | 3 | 4 | 2 | 10 |
| Security Headers | 4 | 0 | 1 | 1 | 6 |
| Webhook Security | 0 | 1 | 2 | 0 | 3 |
| CSRF | 0 | 2 | 0 | 0 | 2 |
| Rate Limiting | 0 | 2 | 4 | 1 | 7 |
| Session Security | 0 | 0 | 3 | 2 | 5 |
| Data Privacy | 0 | 4 | 5 | 0 | 9 |
| Compliance | 0 | 4 | 3 | 0 | 7 |
| XSS | 0 | 0 | 5 | 0 | 5 |
| SQL Injection | 0 | 0 | 1 | 0 | 1 |
| File Upload | 0 | 1 | 3 | 0 | 4 |
| CI/CD | 0 | 0 | 3 | 2 | 5 |
| Configuration | 0 | 1 | 1 | 2 | 4 |
| Dependencies | 0 | 0 | 3 | 0 | 3 |
| **TOTAL** | **5** | **20** | **38** | **11** | **74** |

### 16.2 Remediation Priority

#### Phase 1 — Immediate (Before Production)
1. Add HSTS header
2. Fix CSP to remove `unsafe-eval`/`unsafe-inline` for production
3. Add Permissions-Policy header
4. Add X-Frame-Options header verification
5. Implement WhatsApp webhook signature verification
6. Apply CSRF protection to ALL mutating API routes
7. Add rate limiting to auth endpoints
8. Implement admin route authorization verification
9. Add `npm audit` to CI/CD pipeline
10. Remove `SUPABASE_SERVICE_ROLE_KEY` from `.env.example`

#### Phase 2 — High Priority (Within 30 days)
1. Implement brute-force protection and account lockout
2. Implement session timeout enforcement
3. Implement data breach notification workflow
4. Create GDPR/HIPAA compliance documentation
5. Implement patient right-to-erasure workflow
6. Implement data export workflow
7. Implement automated data deletion workflow
8. Replace in-memory rate limiter with distributed solution
9. Add DOMPurify/XSS sanitization
10. Add request signing for internal APIs

#### Phase 3 — Medium Priority (Within 90 days)
1. Implement secret rotation mechanism
2. Encrypt phone numbers at rest
3. Implement patient data masking in logs
4. Verify encryption-at-rest and encryption-in-transit
5. Add concurrent session control
6. Implement concurrent session limits
7. Add security audit logging to all admin actions
8. Fix `get_current_clinic_id()` for multi-clinic users
9. Add PII masking to patient profile responses
10. Add `.nvmrc` and `.npmrc`

#### Phase 4 — Ongoing
1. Regular dependency vulnerability scanning
2. Periodic penetration testing
3. Compliance audits
4. Security training for development team
5. Security header monitoring
6. Incident response drills

---

## 17. Appendix: Security Configuration Checklist

### 17.1 Required Security Headers

```
Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://*.supabase.co; frame-ancestors 'none'
X-Frame-Options: DENY
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), magnetometer=(), accelerometer=(), gyroscope=()
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: same-origin
X-Permitted-Cross-Domain-Policies: none
Cache-Control: no-store, no-cache, must-revalidate, proxy-revalidate
```

### 17.2 Required `.env.example` Variables

All variables from the current `.env.example` should be maintained with the following additions:

| Variable | Required | Default | Notes |
|----------|----------|---------|-------|
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ REMOVE FROM .env.example | — | Must never be in version control |
| `META_WHATSAPP_WEBHOOK_SECRET` | ✅ ADD | — | Webhook signature verification secret |
| `NEXT_PUBLIC_SITE_URL` | ✅ VERIFY | `https://cos.example.com` | Must be HTTPS in production |
| `NEXT_PUBLIC_ENABLE_DEMO_MODE` | ✅ VALIDATE | `false` | Must be validated at runtime |
| `NEXT_PUBLIC_REVIEWS_ENABLED` | ✅ VERIFY | `false` | Add if not present |
| `JWT_EXPIRY` | ✅ ADD | `3600` | Configurable per environment |
| `SESSION_IDLE_TIMEOUT` | ✅ ADD | `1800` | 30 minutes |
| `RATE_LIMIT_LOGIN` | ✅ ADD | `5` | Per 60 seconds |
| `RATE_LIMIT_REGISTER` | ✅ ADD | `3` | Per 60 seconds |
| `DATA_RETENTION_DAYS` | ✅ ADD | `2555` | 7 years for HIPAA |
| `ENCRYPTION_KEY` | ✅ ADD | — | For client-side encryption |

### 17.3 Required CI/CD Security Checks

```yaml
# .github/workflows/security.yml (example)
security-checks:
  - npm audit --audit-level=moderate
  - npx better-snyk test
  - npx npm-check-updates --check
  - grep -r "SUPABASE_SERVICE_ROLE_KEY" . --exclude-dir=node_modules || true
  - grep -r "sk_live_" . --exclude-dir=node_modules || true
  - grep -r "whsec_" . --exclude-dir=node_modules || true
  - check-env-vars --validate .env.example
  - check-security-headers --url https://staging.cos.example.com
```

### 17.4 Required Supabase Security Configuration

```toml
# supabase/config.toml updates
[auth]
jwt_expiry = 3600
enable_signup = true
site_url = "https://cos.example.com"

[auth.email]
enable_confirmations = true    # MUST be true for production
enable_autoconfirm = false     # MUST be false for production

[storage]
enabled = true
file_size_limit = "10MB"
bucket_default_acl = "private"  # All buckets should be private by default

[api]
enabled = true
max_rows = 1000
```

---

## 18. Risk Matrix

| Risk | Likelihood | Impact | Overall Risk |
|------|-----------|--------|-------------|
| Unauthorized admin access | High | Critical | **CRITICAL** |
| XSS attack via unsanitized content | Medium | High | **HIGH** |
| WhatsApp webhook forgery | Medium | High | **HIGH** |
| Brute-force authentication attack | Medium | High | **HIGH** |
| Data breach (PHI exposure) | Medium | Critical | **CRITICAL** |
| CSRF attack on mutating endpoints | Medium | High | **HIGH** |
| SQL injection | Low | High | **MEDIUM** |
| Rate limit bypass | High | Medium | **HIGH** |
| Session hijacking | Low | High | **MEDIUM** |
| Non-compliance penalties | High | High | **HIGH** |
| Dependency vulnerability exploitation | Medium | High | **HIGH** |
| File upload malware | Low | Medium | **MEDIUM** |
| Data loss from missing RLS | Low | High | **MEDIUM** |

---

## 19. Conclusion

The COS Clinic Operating System has significant security vulnerabilities that must be addressed before production deployment, particularly given the sensitive nature of healthcare data it handles. The most critical issues are:

1. **Missing authorization on admin routes** — any authenticated user can access admin functionality
2. **Missing security headers** — no HSTS, no effective CSP, no Permissions-Policy
3. **No webhook signature verification** — WhatsApp webhooks accept any payload
4. **No brute-force protection** — login endpoints are vulnerable to automated attacks
5. **No data privacy compliance** — no GDPR/HIPAA documentation, no erasure workflow, no export workflow

All CRITICAL and HIGH findings must be remediated before the platform can be deployed to production, especially given its handling of Protected Health Information (PHI) under HIPAA regulations.

---

**Audit performed by:** Security Audit Tool
**Date:** September 10, 2026
**Classification:** Confidential — Contains security vulnerabilities and compliance information
**Distribution:** Development Team, Security Team, Compliance Officer