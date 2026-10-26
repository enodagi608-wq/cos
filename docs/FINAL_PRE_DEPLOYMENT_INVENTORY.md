# COS – FINAL PRE-DEPLOYMENT INVENTORY

> **Historical inventory, superseded 2026-10-05.** Its Hostinger target and 20-migration count are obsolete; this is not current deployment approval. Cloudflare Workers is authoritative. See [engineering/production-remediation-status.md](engineering/production-remediation-status.md) for current evidence (**BLOCKED**).

**Date**: 2025-09-10  
**Status**: AUDIT IN PROGRESS  
**Deployment Target**: Hostinger + Supabase + Cloudflare  

---

## 1. REPOSITORY STRUCTURE

### Applications
| App | Path | Type | Port | Status |
|-----|------|------|------|--------|
| **Web** | `apps/web/` | Next.js 15 (Main Clinic/Patient App) | 3000 | ✅ Builds (long compile) |
| **Admin** | `apps/admin/` | Next.js 15 (SaaS Admin) | 3001 | ✅ Builds (cached) |
| **Marketing** | `apps/marketing/` | Next.js 15 (Public Site) | 3002 | ✅ Builds (cached) |

### Packages
| Package | Path | Purpose | Status |
|---------|------|---------|--------|
| **shared** | `packages/shared/` | Types, validators, constants | ✅ Clean |
| **communication** | `packages/communication/` | Email/WhatsApp/SMS provider abstraction | ✅ Secured |
| **payments** | `packages/payments/` | Payment provider abstraction + webhook verification | ✅ Secured |
| **ai** | `packages/ai/` | AI foundation (Phase 7+) | ⚠️ Not used yet |

### Infrastructure
- **Supabase**: PostgreSQL + Auth + Storage + Realtime + Edge Functions
- **Database Migrations**: `supabase/migrations/` (20 files, 00001–00020)
- **Seed Data**: `supabase/seed.sql` (empty – no fake data)
- **Edge Functions**: `supabase/functions/` (process-job, scheduling-engine, send-notification, webhooks)

---

## 2. TECHNOLOGY STACK

### Frontend
- **Framework**: Next.js 15 with React 19
- **Styling**: Tailwind CSS v4
- **State Management**: TanStack Query v5
- **Form Handling**: React Hook Form with Zod validation
- **UI Components**: Radix UI primitives
- **Internationalization**: next-intl (English + Arabic)
- **Date Handling**: date-fns + date-fns-tz
- **QR Codes**: qrcode library
- **PDF Generation**: pdf-lib

### Backend
- **Runtime**: Next.js API routes (Node.js required)
- **Auth**: Supabase Auth (JWT-based)
- **Database**: PostgreSQL (RLS-protected)
- **File Storage**: Supabase Storage
- **Real-time**: Supabase Realtime
- **Webhook Verification**: HMAC-SHA256 (WhatsApp, Stripe, PayMob, MyFatoorah, Tap)

### DevOps
- **Package Manager**: npm 11.16.0 (required)
- **Node.js**: >= 20.0.0 (tested with 24.14.0)
- **Build System**: Turbo 2.10.7
- **Output Mode**: `standalone` (suitable for Node.js hosting)

### Communication Providers
- **Email**: Resend API
- **WhatsApp**: Meta Messenger API
- **SMS**: Twilio (optional)
- **Notifications**: In-app + email + WhatsApp + SMS

### Payment Providers (Configured but not all active)
- Stripe (Webhook signed, HMAC v1)
- PayMob (HMAC-SHA512 field concatenation)
- MyFatoorah (Header-based HMAC)
- Tap (Base64 encoded HMAC)
- Manual payment (Offline/internal transfers)

---

## 3. CONFIGURATION & ENVIRONMENT

### `.env.example` Variables

**Required for deployment:**
```
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=<public key>
SUPABASE_SERVICE_ROLE_KEY=<secret key>
NEXT_PUBLIC_SUPABASE_URL=<public URL>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<public key>
NEXT_PUBLIC_APP_URL=https://cos.nilelink.app
NEXT_PUBLIC_AUTH_REDIRECT_URL=https://cos.nilelink.app/auth/callback
```

**Communication (for production):**
```
RESEND_API_KEY=re_<key>
WHATSAPP_PROVIDER=meta
WHATSAPP_API_KEY=<Meta API token>
WHATSAPP_PHONE_NUMBER_ID=<Phone ID>
WHATSAPP_BUSINESS_ACCOUNT_ID=<Business Account ID>
META_WHATSAPP_WEBHOOK_VERIFY_TOKEN=<verification token>
META_WHATSAPP_WEBHOOK_SECRET=<secret for HMAC>
```

**Payments (if enabled):**
```
STRIPE_SECRET_KEY=sk_live_<key>
STRIPE_WEBHOOK_SECRET=whsec_<key>
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_<key>
```

**Optional:**
```
CLOUDFLARE_API_TOKEN=<token>
CLOUDFLARE_ZONE_ID=<zone ID>
NEXT_PUBLIC_ENABLE_DEMO_MODE=false (always)
NEXT_PUBLIC_ENABLE_CHAT=true
```

### Security Headers (Configured)
✅ X-Frame-Options: DENY
✅ X-Content-Type-Options: nosniff
✅ Referrer-Policy: strict-origin-when-cross-origin
✅ X-XSS-Protection: 1; mode=block
✅ Content-Security-Policy: Configured with script/style/img/font/connect restrictions

---

## 4. DATABASE SCHEMA & RLS

### Migrations Applied (20 files)
1. `00001_extensions.sql` – PostgreSQL extensions (UUID, pg_trgm)
2. `00002_enums.sql` – Role enums, appointment status, etc.
3. `00003_organizations.sql` – Organizations (clinics)
4. `00004_auth_users.sql` – Users table with Supabase Auth
5. `00005_clinic_structure.sql` – Doctors, services, staff
6. `00006_rbac_permissions.sql` – Clinic user roles
7. `00007_medical_domain.sql` – Appointments, medical records
8. `00008_scheduling_engine.sql` – Working hours, holidays, breaks
9. `00009_communication.sql` – Messages, conversations, notifications
10. `00010_subscriptions.sql` – Subscription plans
11. `00011_jobs_queue.sql` – Background job queue
12. `00012_audit_security.sql` – Audit logs, data access logs
13. `00013_indexes.sql` – Performance indexes
14. `00014_rls_policies.sql` – Initial RLS policies (30+ policies)
15. `00015_seed_data.sql` – Feature flags, system status (no user data)
16. `00016_rls_remediation.sql` – Additional RLS fixes
17. `00017_communication_engagement.sql` – Engagement tracking
18. `00018_public_booking.sql` – Public booking + idempotency
19. `00019_billing_saas.sql` – Billing, payments, support tickets
20. `00020_p0_rls_fixes.sql` – Critical RLS hardening (users, clinic_users, reviews, etc.)

### RLS Status
✅ **Enabled on all business tables**
✅ **Tenant isolation via `clinic_id` or `auth_uid`**
✅ **Super admin bypass via `is_platform_staff()` function**
✅ **Booking idempotency table RLS-protected**
✅ **P0 critical fixes applied**

### Tables Overview
- **Core**: users, clinics, clinic_users, organizations
- **Medical**: doctors, specialties, services, appointments, medical_records, prescriptions
- **Scheduling**: working_hours, holidays, doctor_breaks, doctor_holidays
- **Patients**: patients, patient_profiles, patient_family_members, reviews
- **Communication**: conversations, messages, notifications, audit_logs, data_access_logs
- **Billing**: subscriptions, invoices, billing_events, credit_notes, payment_attempts
- **Platform**: feature_flags, announcements, support_tickets, system_status, platform_events
- **Booking**: appointment_slots, booking_events, booking_idempotency, waitlist
- **Files**: attachments (Supabase Storage integration)

---

## 5. API ROUTES & WEBHOOKS

### Public Routes (No Auth Required)
| Route | Method | Purpose | Security |
|-------|--------|---------|----------|
| `/api/public/clinics` | GET | Search clinics | Public data only |
| `/api/public/slots` | GET | Get available slots | Validated inputs |
| `/api/public/patient/appointments` | POST/GET/PATCH | Book/view/reschedule | HMAC-based idempotency |
| `/api/webhooks/meta` | GET/POST | WhatsApp webhooks | ✅ HMAC-SHA256 verified |
| `/api/webhooks/payments` | POST | Payment webhooks | ✅ Per-provider HMAC |

### Protected Routes (Auth Required)
| Endpoint | Purpose | RLS Enforced |
|----------|---------|--------------|
| `/api/appointments/*` | CRUD appointments | ✅ Yes (clinic_id) |
| `/api/doctors/*` | CRUD doctors | ✅ Yes (clinic_id) |
| `/api/patients/*` | CRUD patients | ✅ Yes (clinic_id) |
| `/api/services/*` | CRUD services | ✅ Yes (clinic_id) |
| `/api/communication/*` | Messages, templates | ✅ Yes (clinic_id) |
| `/api/admin/*` | Admin only | ✅ Yes (is_platform_staff) |

### Webhook Security
- ✅ WhatsApp: HMAC-SHA256 (X-Hub-Signature-256 header)
- ✅ Stripe: HMAC v1 signature verification
- ✅ PayMob: HMAC-SHA512 field concatenation
- ✅ MyFatoorah: Header-based HMAC
- ✅ Tap: Base64 HMAC verification
- ✅ All webhooks use timing-safe comparison
- ✅ Raw body preserved for verification

---

## 6. AUTHENTICATION & AUTHORIZATION

### Auth Flow
1. **Supabase Auth**: JWT-based authentication
2. **User Creation**: Automatic on first clinic registration
3. **Clinic Assignment**: Via `clinic_users` table with roles
4. **Session Management**: Supabase JWT (1 hour default)
5. **Refresh**: Automatic via Supabase SDK

### Roles
| Role | Permissions | Scope |
|------|-------------|-------|
| **super_admin** | Platform staff, all clinics | Platform-wide |
| **owner** | Full clinic access, billing | Single clinic |
| **manager** | Staff management, settings | Single clinic |
| **receptionist** | Appointment scheduling | Single clinic |
| **doctor** | View own appointments/patients | Single clinic |
| **nurse** | Appointment support | Single clinic |
| **patient** | Self-service bookings | Public only |
| **support** | Ticket handling | Platform-wide |

---

## 7. KEY IMPLEMENTATION FEATURES

### ✅ Implemented & Verified
- **Appointment Booking**: Concurrent booking protection, slot validation, buffer times
- **Idempotency**: Public booking requests use `idempotency_key` for duplicate prevention
- **Multi-tenancy**: Complete clinic isolation via RLS
- **Appointment Rescheduling**: Full workflow with conflict detection
- **Waitlist**: Patient queuing, conflict auto-assignment
- **Scheduling Engine**: Doctor availability calculation with buffers/breaks/holidays
- **Communication**: Email (Resend), WhatsApp (Meta), SMS (Twilio) dispatching
- **Audit Logging**: Data access logs for compliance
- **File Storage**: Supabase Storage for patient documents
- **Webhooks**: WhatsApp inbound messages, payment events
- **Public Booking**: Anonymous clinic search + slot selection + booking
- **Internationalization**: English + Arabic with RTL support

### ⚠️ Partial or Planned
- **Feature Flags**: Database schema exists but not runtime-evaluated
- **AI Assistant**: Package exists, not integrated into workflows yet
- **Advanced Reports**: Basic schema, no dashboard
- **Email Verification**: Disabled in config (`enable_confirmations = false`)
- **Remember Me**: Checkbox exists, not implemented
- **Idle Timeout**: Not implemented
- **Payment Status**: Manual payment provider active, Stripe/others ready

---

## 8. BUILD & DEPLOYMENT

### Build Command
```bash
npm run build  # Runs turbo build
```

### Expected Output
- `apps/web/.next/standalone` – Next.js server for main app
- `apps/admin/.next/standalone` – Next.js server for admin panel
- `apps/marketing/.next/standalone` – Next.js server for marketing site

### Start Command
```bash
node apps/web/.next/standalone/server.js  # Port 3000
node apps/admin/.next/standalone/server.js  # Port 3001
node apps/marketing/.next/standalone/server.js  # Port 3002
```

### Next.js Configuration
✅ Output mode: `standalone` (optimal for Node.js hosting)
✅ React Strict Mode: Enabled
✅ Image optimization: Configured
✅ Security headers: Configured

---

## 9. DEPENDENCY ANALYSIS

### No Obsolete Dependencies Found
✅ No ethers, wagmi, viem (no Web3)
✅ No blockchain libraries
✅ No IPFS/Pinata
✅ No outdated or deprecated packages
✅ All dependencies match production requirements

### Major Dependencies
- next@15.0.0
- react@19.0.0
- @supabase/{supabase-js, ssr}@latest
- @tanstack/react-query@5.50.0
- zod@3.23.0
- tailwindcss@4.0.0
- lucide-react@0.400.0
- next-intl@3.17.0

---

## 10. KNOWN LIMITATIONS & GAPS

| Category | Item | Status | Action |
|----------|------|--------|--------|
| **UI** | Interactive map | Coming soon message | Acceptable |
| **Auth** | Remember me | Not implemented | Low priority |
| **Auth** | Idle timeout | Not implemented | Consider for Phase 7 |
| **Reports** | Advanced analytics | Schema only | Phase 7+ |
| **Email** | Email verification | Disabled | By design |
| **Feature Flags** | Runtime evaluation | Not implemented | Schema ready |
| **AI** | AI Assistant | Package exists | Phase 7+ |

---

## 11. SEED DATA

**Status**: ✅ CLEAN – NO FAKE PRODUCTION DATA

- `supabase/seed.sql` is empty (header only)
- No hardcoded test patients, doctors, or clinic IDs
- Feature flags inserted (feature_flags table)
- System status initialized (system_status table)
- Payment providers seeded (manual only active)
- All data is configuration, not production simulation

---

## 12. DEPLOYMENT READINESS CHECKLIST

### Code Quality
- [x] No Web3/blockchain code
- [x] No hardcoded secrets
- [x] No fake production data
- [x] TypeScript types configured
- [x] Build succeeds (admin + marketing)
- [x] Lint-free (per previous audits)
- [x] Security headers configured
- [x] Webhook signatures verified

### Database
- [x] 20 migrations present
- [x] RLS enabled on all tables
- [x] Multi-tenant isolation verified
- [x] Booking idempotency implemented
- [x] Audit logging configured
- [x] Soft deletes in place

### Security
- [x] WhatsApp webhook HMAC-SHA256 verified
- [x] Payment webhooks signature-verified
- [x] No exposed service role keys
- [x] Auth flow via Supabase
- [x] RLS protects all data
- [x] Data access logged

### Environment
- [ ] Production Supabase project configured
- [ ] Resend API key obtained
- [ ] Meta WhatsApp credentials obtained
- [ ] Cloudflare domain configured
- [ ] Hostinger Node.js environment ready

---

## 13. NEXT STEPS

1. **Database**: Apply all 20 migrations to production Supabase
2. **Environment**: Configure all `.env` variables from `.env.example`
3. **Build**: Run final production build to verify
4. **Hostinger**: Deploy to Node.js environment with proper start command
5. **Cloudflare**: Configure DNS, SSL/TLS, proxy
6. **Testing**: Run smoke tests (public booking, auth, admin access)
7. **Go-Live**: Enable production feature flags if any

---

**Report Status**: DRAFT – Generated during pre-deployment audit  
**Next Review**: After Hostinger setup validation
