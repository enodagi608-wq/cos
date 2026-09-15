# COS — Final Repair Roadmap

**Date:** 2026-09-10  
**Repository:** COS Clinic Operating System  
**Goal:** Achieve production-ready launch  
**Priority System:** P0 (Critical) → P1 (High) → P2 (Medium) → P3 (Low)

---

## Phase Overview

| Phase | Priority | Timeline | Focus |
|-------|----------|----------|-------|
| **Phase 1** | P0 | Week 1-2 | Critical infrastructure fixes |
| **Phase 2** | P1 | Week 3-6 | Core feature completion |
| **Phase 3** | P2 | Week 7-10 | Production hardening |
| **Phase 4** | P3 | Week 11-14 | Polish and future features |

---

## 1. P0 — CRITICAL (Must Fix Before Any Other Work)

These items block all other development. Without these, no feature can function in production.

### 1.1 Implement Edge Functions

**Priority:** P0 — CRITICAL  
**Effort:** 3-4 weeks  
**Assignee:** Backend Engineer  

#### 1.1.1 Scheduling Engine (`supabase/functions/scheduling-engine/index.ts`)

**Current State:** All 7 steps commented out, returns empty array  
**Required Implementation:**

```
Step 1: Validate inputs — validate clinic_id, doctor_id, service_id, date
Step 2: Load clinic hours + slot_interval from Supabase
Step 3: Load doctor hours, breaks, holidays from Supabase
Step 4: Load appointments for that date from Supabase
Step 5: Load service details + buffers from Supabase
Step 6: Calculate available slots using the algorithm from lib/scheduling/engine.ts
Step 7: Return sorted array of available TimeSlot objects
```

**Deliverables:**
- Uncomment and implement all 7 steps
- Connect to Supabase using `createSupabaseClient()`
- Use the existing `generateAvailableSlots()` logic from `lib/scheduling/engine.ts`
- Add proper error handling with specific error codes
- Add request validation with Zod
- Add CORS handling (already present)
- Add comprehensive logging

**Testing:**
- Unit test with Supabase mock
- Integration test against Supabase sandbox
- Load test with concurrent slot requests

#### 1.1.2 Process Job (`supabase/functions/process-job/index.ts`)

**Current State:** Returns `{ processed: true }` unconditionally  
**Required Implementation:**

```
Job Types to Implement:
- Notification dispatch jobs
- Appointment reminder jobs
- Billing/invoice generation jobs
- Report generation jobs
- Cleanup/archival jobs
```

**Deliverables:**
- Job type router (switch on job type)
- Database job status tracking
- Integration with communication providers for notifications
- Integration with billing engine for invoice generation
- Retry mechanism for failed jobs
- Job queue priority system
- Dead letter queue for permanently failed jobs

**Testing:**
- Job type routing tests
- Failure recovery tests
- Retry mechanism tests

#### 1.1.3 Send Notification (`supabase/functions/send-notification/index.ts`)

**Current State:** Returns `{ sent: true }` unconditionally  
**Required Implementation:**

```
Integration Points:
- Read notification from Supabase by notification_id
- Determine channel (email, sms, whatsapp)
- Call appropriate provider via communication engine
- Update notification status in database
- Handle delivery receipts
- Handle failure with retry
```

**Deliverables:**
- Fetch notification record from Supabase
- Route to correct provider (Resend/Twilio/Meta/Console)
- Update notification status in database (sent/failed)
- Store provider message ID for tracking
- Add delivery receipt handling
- Add failure logging with error details

**Testing:**
- Notification dispatch tests for each channel
- Failure handling tests
- Status update verification

### 1.2 Fix Authorization at API Level

**Priority:** P0 — CRITICAL  
**Effort:** 1-2 weeks  
**Assignee:** Backend Engineer  

**Current State:** `requireClinicAccess()` exists but may have gaps in role-based access control  
**Required Fixes:**

- Verify all API routes use `requireClinicAccess()` or equivalent
- Add role-based authorization checks (owner, doctor, receptionist, patient)
- Ensure RLS policies are correctly enforced on all tables
- Add API-level authorization middleware for each route group
- Validate that users can only access their own clinic's data
- Add permission checks for sensitive operations (delete, update billing)
- Implement row-level security validation for all Supabase queries
- Add authorization audit logging for permission-denied events

### 1.3 Configure Environment Variables

**Priority:** P0 — CRITICAL  
**Effort:** 1-2 days  
**Assignee:** DevOps Engineer  

**Required Environment Variables:**

```bash
# Supabase
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=

# Authentication
SUPABASE_EMAIL_REDIRECT_URL=
NEXTAUTH_URL=

# Payment Providers
STRIPE_API_KEY=
STRIPE_WEBHOOK_SECRET=
MYFOUTOORAH_API_TOKEN=
MYFOUTOORAH_WEBHOOK_SECRET=
PAYMOB_API_KEY=
PAYMOB_HMAC_SECRET=
PAYMOB_INTEGRATION_ID=
TAP_API_KEY=

# Communication Providers
RESEND_API_KEY=
RESEND_FROM_EMAIL=
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=
META_ACCESS_TOKEN=
META_PHONE_NUMBER_ID=

# Application
NEXT_PUBLIC_APP_URL=
NODE_ENV=production
SECRET_KEY=
```

**Deliverables:**
- Create `.env.production` template
- Document all required variables in `.env.example`
- Set up environment variable management in Vercel
- Validate all variables on application startup
- Add runtime validation for missing critical variables
- Add startup health check that verifies all environment variables

### 1.4 Disable Supabase Auto-Confirm

**Priority:** P0 — CRITICAL  
**Effort:** 1-2 hours  
**Assignee:** Backend Engineer  

**Current State:** Supabase auto-confirm likely enabled (security risk)  
**Required Action:**

- Disable auto-confirm in Supabase Auth settings
- Enable email verification requirement
- Configure email verification template in Supabase
- Add verification redirect handling in the application
- Add verification status check in `AuthProvider`
- Add unverified user redirect to verification page
- Add resend verification email functionality

**Verification:**
- Test that new users cannot access protected routes without verification
- Test that verification emails are sent correctly
- Test that verified users can access all features

---

## 2. P1 — HIGH (Must Fix Before Beta)

These items are essential for a functional beta release. Without them, the product cannot be tested by real users.

### 2.1 Implement Marketing Login/Register

**Priority:** P1 — HIGH  
**Effort:** 2-3 weeks  
**Assignee:** Frontend Engineer  

**Current State:** Static HTML divs with no form handling  
**Required Implementation:**

- Convert static divs to actual `<input>` elements with form state
- Add `onSubmit` handlers with form validation
- Connect login to Supabase Auth `signInWithPassword()`
- Connect register to Supabase Auth `signUp()` with email verification
- Add form validation (Zod schemas)
- Add error display for authentication errors
- Add loading states during API calls
- Add redirect after successful login (to `/dashboard`)
- Add redirect to login for unauthenticated users
- Add password reset flow
- Add "Remember me" checkbox
- Add social login options (Google, Apple) if required

**Deliverables:**
- Fully functional login page with Supabase Auth integration
- Fully functional register page with email verification
- Password reset page
- Auth callback page (`/auth/callback`)
- Protected route redirect logic
- Form validation with Zod
- Error handling and display

### 2.2 Add E2E Tests

**Priority:** P1 — HIGH  
**Effort:** 3-4 weeks  
**Assignee:** QA Engineer  

**Current State:** `tests/e2e/` directory is completely empty  
**Required Implementation:**

- Set up Playwright or Cypress testing framework
- Configure test environment with Supabase test instance
- Write E2E test scenarios:

```
Core E2E Test Scenarios:
1. User Registration → Email Verification → Login
2. Patient Booking Flow (select doctor → select slot → book appointment)
3. Reception Appointment Management (create → view → update → cancel)
4. Doctor Schedule View (view availability → see booked slots)
5. Payment Flow (select plan → enter payment → confirm)
6. Notification Flow (book appointment → receive reminder)
7. Admin User Management (create user → assign role → remove user)
8. Queue Management (patient arrives → join queue → called → complete)
```

**Deliverables:**
- Playwright/Cypress configured in project
- E2E test suite with 10+ test scenarios
- CI/CD integration for E2E tests
- Test reporting dashboard
- Screenshot comparison for visual regression
- Cross-browser testing (Chrome, Firefox, Safari)

### 2.3 Add Tests for Packages

**Priority:** P1 — HIGH  
**Effort:** 2-3 weeks  
**Assignee:** QA Engineer  

**Current State:** Only `apps/web/src/app/api/__tests__/clinics.test.ts` and scheduling tests exist  
**Required Test Coverage:**

```
Packages to Test:
- packages/shared: All types, constants, validators
- packages/payments: All providers (Stripe, MyFatoorah, Paymob, Tap, None)
- packages/communication: All providers (Resend, Twilio, Meta, Console)
- packages/ai: Prompt rendering, type validation
- apps/web/lib/api: Error handling, rate limiting, security utilities
- apps/web/lib/billing: Billing enforcement, usage tracking
- apps/web/lib/audit: Audit log writing
- apps/web/lib/scheduling: All scheduling utilities
- apps/web/lib/communication: Template engine, provider factory
```

**Deliverables:**
- Vitest test suite for all packages
- Minimum 80% code coverage across all packages
- Mock Supabase client for offline testing
- Provider-specific tests with mock API responses
- Edge case test coverage for all provider implementations
- Integration tests for engine functions

### 2.4 Fix Mobile Responsive Sidebar

**Priority:** P1 — HIGH  
**Effort:** 1-2 weeks  
**Assignee:** Frontend Engineer  

**Required Implementation:**

- Add hamburger menu for mobile navigation
- Implement responsive sidebar that collapses on mobile
- Add touch-friendly navigation gestures
- Ensure all dashboard pages are mobile-responsive
- Test on various screen sizes (320px, 768px, 1024px, 1440px)
- Add mobile-specific CSS optimizations
- Implement sticky headers for mobile
- Add swipe gestures for navigation if applicable

### 2.5 Configure Deployment

**Priority:** P1 — HIGH  
**Effort:** 1-2 weeks  
**Assignee:** DevOps Engineer  

**Required Configuration:**

#### `.vercel.json`
```json
{
  "buildCommand": "npm run build",
  "devCommand": "npm run dev",
  "installCommand": "npm install",
  "framework": "nextjs",
  "regions": ["iad1", "sfo1"],
  "functions": {
    "supabase/functions/**/*.ts": {
      "runtime": "edge"
    }
  },
  "crons": [
    { "path": "/api/cron/notifications", "schedule": "*/15 * * * *" },
    { "path": "/api/cron/billing", "schedule": "0 0 * * *" }
  ]
}
```

**Deliverables:**
- Create `.vercel.json` configuration
- Configure domain names in Vercel dashboard
- Set up SSL/TLS certificates (automatic from Vercel)
- Configure Supabase Edge Functions deployment
- Set up preview deployments for PRs
- Configure branch deployment settings
- Set up custom domain DNS records
- Configure Vercel analytics integration
- Set up deployment rollback mechanism
- Configure environment variables in Vercel dashboard

### 2.6 Add Email Verification UI

**Priority:** P1 — HIGH  
**Effort:** 1-2 weeks  
**Assignee:** Frontend Engineer  

**Required Implementation:**

- Create email verification page (`/verify-email`)
- Handle verification token from Supabase
- Show verification status (pending, verified, failed, expired)
- Add resend verification email button
- Add countdown timer for resend
- Add redirect to login after verification
- Add verification instructions in welcome email
- Add verification reminder for unverified users
- Add verification status in user profile

### 2.7 Add Queue Management

**Priority:** P1 — HIGH  
**Effort:** 3-4 weeks  
**Assignee:** Full-Stack Engineer  

**Required Implementation:**

- Create queue management page for reception
- Implement real-time queue status with Supabase Realtime
- Add patient check-in/check-out flow
- Add queue priority system (emergency, regular, follow-up)
- Add queue number generation
- Add SMS/WhatsApp notifications for queue position
- Add doctor view of current queue
- Add patient view of queue position (via public link)
- Add queue statistics and analytics
- Add historical queue data

### 2.8 Add Doctor Workspace

**Priority:** P1 — HIGH  
**Effort:** 3-4 weeks  
**Assignee:** Full-Stack Engineer  

**Required Implementation:**

- Create doctor dashboard page
- Implement doctor calendar view with available/busy slots
- Add patient list for today's appointments
- Add appointment details view
- Add prescription/treatment notes
- Add patient history view
- Add video consultation integration (if applicable)
- Add schedule management (doctor can set availability)
- Add appointment status management (confirm, cancel, complete)
- Add notification preferences for doctor

---

## 3. P2 — MEDIUM (Fix Before Production)

These items improve stability, security, and performance before production launch.

### 3.1 Fix RTL Issues

**Priority:** P2 — MEDIUM  
**Effort:** 1-2 weeks  
**Assignee:** Frontend Engineer  

**Required Fixes:**

- Audit all components for RTL layout issues
- Fix CSS that assumes LTR direction
- Test Arabic pages with RTL layout
- Fix any `margin-left` / `padding-left` that should be `margin-inline-start`
- Fix icon direction (arrows, chevrons should flip in RTL)
- Fix table header alignment
- Fix form label positioning
- Add RTL-specific test cases
- Verify all Tailwind CSS RTL classes work correctly

### 3.2 Add i18n to Admin and Marketing

**Priority:** P2 — MEDIUM  
**Effort:** 2-3 weeks  
**Assignee:** Frontend Engineer  

**Required Implementation:**

- Add Arabic translations for admin panel
- Add Arabic translations for marketing pages
- Add Arabic translations for dashboard pages
- Add translation keys for all UI strings
- Implement locale switching in admin panel
- Add language selector in marketing site
- Add RTL support toggle
- Add date/time formatting for Arabic locale
- Add number formatting for Arabic locale
- Add RTL-aware icon components

### 3.3 Add Global Error Boundary

**Priority:** P2 — MEDIUM  
**Effort:** 2-3 days  
**Assignee:** Frontend Engineer  

**Required Implementation:**

- Add React Error Boundary component at app root
- Add Next.js error handling (`error.tsx`, `not-found.tsx`)
- Add global error logging to Supabase
- Add user-friendly error display pages
- Add error reporting integration (Sentry or similar)
- Add error categorization (network, server, client, validation)
- Add automatic retry for network errors
- Add graceful degradation for failed features

### 3.4 Fix CORS Configuration

**Priority:** P2 — MEDIUM  
**Effort:** 1-2 days  
**Assignee:** DevOps Engineer  

**Required Fixes:**

- Update `corsHeaders` in `_shared/cors.ts` to use specific origins instead of `*`
- Add production frontend URL to allowed origins
- Add staging frontend URL to allowed origins
- Add admin panel URL to allowed origins
- Configure CORS for Supabase Edge Functions
- Add proper CORS headers for API routes
- Test CORS configuration with all frontend URLs
- Add CORS error monitoring

### 3.5 Add CSRF Protection

**Priority:** P2 — MEDIUM  
**Effort:** 1-2 weeks  
**Assignee:** Security Engineer  

**Required Implementation:**

- Add CSRF token generation and validation
- Implement CSRF protection for all state-changing API routes (POST, PUT, DELETE)
- Add CSRF token to cookies
- Validate CSRF token in middleware
- Add CSRF protection for payment webhooks
- Add CSRF error handling and logging
- Test CSRF protection with automated tools

### 3.6 Add Image Optimization

**Priority:** P2 — MEDIUM  
**Effort:** 1 week  
**Assignee:** Frontend Engineer  

**Required Implementation:**

- Add `next/image` component usage throughout the app
- Configure image optimization in `next.config.js`
- Add responsive image sizes
- Add WebP format support
- Add lazy loading for below-the-fold images
- Add placeholder images for loading states
- Add image blur-up effect for profile photos
- Configure Supabase Storage for image hosting
- Add image compression pipeline
- Add alt text validation

### 3.7 Add Sitemap and Robots.txt

**Priority:** P2 — MEDIUM  
**Effort:** 2-3 days  
**Assignee:** Frontend Engineer  

**Required Implementation:**

- Generate dynamic sitemap (`/sitemap.xml`) for all public pages
- Add route-based sitemap generation
- Configure `robots.txt` with proper directives
- Add sitemap for marketing pages
- Add sitemap for clinic pages (dynamic routes)
- Submit sitemap to Google Search Console
- Add sitemap to Vercel configuration

### 3.8 Add Retry Mechanism for Communications

**Priority:** P2 — MEDIUM  
**Effort:** 1-2 weeks  
**Assignee:** Backend Engineer  

**Required Implementation:**

- Add retry logic to communication engine (`sendViaChannel`)
- Implement exponential backoff for provider failures
- Add max retry limit (3 attempts)
- Add circuit breaker pattern for failing providers
- Add retry queue for failed messages
- Add dead letter queue for permanently failed messages
- Add retry metrics and monitoring
- Add retry logging for debugging

### 3.9 Configure Payment Providers

**Priority:** P2 — MEDIUM  
**Effort:** 1-2 weeks  
**Assignee:** Backend Engineer  

**Required Configuration:**

- Connect Stripe with actual API keys
- Connect MyFatoorah with actual API keys
- Connect Paymob with actual API keys
- Connect Tap with actual API keys
- Configure webhook endpoints for each provider
- Test payment flows with test/sandbox mode
- Add payment method selection UI
- Add payment success/failure handling
- Add payment receipt generation
- Add invoice generation after successful payment

---

## 4. P3 — LOW (Polish/Future)

These items enhance the product but are not required for launch.

### 4.1 Add SEO Optimization

**Priority:** P3 — LOW  
**Effort:** 1 week  
**Assignee:** Frontend Engineer  

- Add meta tags to all pages
- Add Open Graph tags for social sharing
- Add JSON-LD structured data
- Add canonical URLs
- Add sitemap auto-generation
- Add robots.txt optimization
- Add page speed optimization
- Add heading hierarchy validation
- Add alt text for all images
- Add semantic HTML structure

### 4.2 Add Analytics Integration

**Priority:** P3 — LOW  
**Effort:** 1 week  
**Assignee:** Frontend Engineer  

- Integrate Google Analytics 4
- Add custom event tracking (page views, button clicks, conversions)
- Add conversion tracking for booking flow
- Add funnel analysis for registration flow
- Add revenue tracking
- Add user behavior tracking
- Add custom dashboards in analytics platform
- Add privacy-compliant tracking (consent management)

### 4.3 Add Audit Log Viewer

**Priority:** P3 — LOW  
**Effort:** 1-2 weeks  
**Assignee:** Full-Stack Engineer  

- Create admin page for viewing audit logs
- Add filtering by date, user, action type, entity
- Add pagination and search
- Add audit log export (CSV, PDF)
- Add audit log statistics (most common actions, recent changes)
- Add real-time audit log updates with Supabase Realtime
- Add role-based access to audit log viewer
- Add audit log retention policy configuration

### 4.4 Add User Management Page

**Priority:** P3 — LOW  
**Effort:** 2-3 weeks  
**Assignee:** Full-Stack Engineer  

- Create admin user list page
- Add user search and filtering
- Add user role assignment
- Add user status management (active, inactive, suspended)
- Add user detail view
- Add user deletion with confirmation
- Add user activity history
- Add bulk user management
- Add user invitation flow

### 4.5 Add Docker Configuration

**Priority:** P3 — LOW  
**Effort:** 1 week  
**Assignee:** DevOps Engineer  

- Create `Dockerfile` for Next.js app
- Create `Dockerfile` for Supabase functions
- Create `docker-compose.yml` for local development
- Add `.dockerignore`
- Configure multi-stage builds
- Add Docker health checks
- Configure Docker for CI/CD
- Add Docker-based testing environment

### 4.6 Refactor Duplicate Permissions

**Priority:** P3 — LOW  
**Effort:** 1 week  
**Assignee:** Backend Engineer  

- Audit all permission checks across codebase
- Identify duplicate permission logic
- Create centralized permission utilities
- Extract shared permission constants
- Remove redundant permission checks
- Add permission consistency tests
- Document permission matrix

### 4.7 Add Design System Documentation

**Priority:** P3 — LOW  
**Effort:** 2-3 weeks  
**Assignee:** Frontend Engineer / Designer  

- Create component library documentation
- Add Storybook or similar documentation tool
- Document all UI components with props, variants, and examples
- Add accessibility guidelines
- Add color palette documentation
- Add typography scale documentation
- Add spacing and layout guidelines
- Add dark mode documentation (if applicable)
- Add Arabic RTL design guidelines
- Add usage examples for common patterns

---

## 5. Implementation Phases with Timeline Estimates

### Phase 1: Critical Infrastructure (Weeks 1-2)

**Goal:** Make the core system functional — edge functions, auth, and deployment.

| Week | Task | Deliverable |
|------|------|-------------|
| Week 1 | Implement scheduling engine Edge Function | Functional slot generation API |
| Week 1 | Implement process-job Edge Function | Background job processor |
| Week 1 | Implement send-notification Edge Function | Notification dispatch system |
| Week 2 | Fix API authorization | All routes properly secured |
| Week 2 | Configure environment variables | All secrets in place |
| Week 2 | Disable Supabase auto-confirm | Email verification enforced |
| Week 2 | Configure deployment | `.vercel.json`, domain, SSL |

**Success Criteria for Phase 1:**
- ✅ All 3 Edge Functions are fully implemented and deployed
- ✅ Users can register, verify email, and login
- ✅ All API routes have proper authorization
- ✅ Application is deployed to production domain with HTTPS
- ✅ No hardcoded `{ sent: true }` or `{ processed: true }` responses
- ✅ Supabase auto-confirm is disabled
- ✅ All environment variables are configured

### Phase 2: Core Feature Completion (Weeks 3-6)

**Goal:** Complete the core user-facing features for a functional beta.

| Week | Task | Deliverable |
|------|------|-------------|
| Week 3 | Implement marketing login/register | Functional authentication flow |
| Week 3 | Add email verification UI | Verification flow complete |
| Week 4 | Add E2E tests | Test suite with 10+ scenarios |
| Week 4 | Add tests for all packages | 80% coverage across packages |
| Week 5 | Fix mobile responsive sidebar | Mobile-friendly navigation |
| Week 5 | Add queue management | Functional queue system |
| Week 5 | Add doctor workspace | Doctor dashboard complete |
| Week 6 | Configure payment providers | All payment gateways connected |
| Week 6 | Add retry mechanism for communications | Reliable message delivery |

**Success Criteria for Phase 2:**
- ✅ Users can register, verify email, and login via marketing pages
- ✅ E2E test suite passes with 10+ scenarios
- ✅ All packages have unit tests with 80%+ coverage
- ✅ Mobile sidebar is responsive and functional
- ✅ Queue management is fully operational
- ✅ Doctor workspace is functional with calendar and patient list
- ✅ All payment providers are connected with test mode working
- ✅ Communication retry mechanism is implemented
- ✅ Beta testers can perform end-to-end booking flow

### Phase 3: Production Hardening (Weeks 7-10)

**Goal:** Fix all security, performance, and stability issues before production launch.

| Week | Task | Deliverable |
|------|------|-------------|
| Week 7 | Fix RTL issues | Arabic layout fully functional |
| Week 7 | Add i18n to admin and marketing | All pages translated to Arabic |
| Week 8 | Add global error boundary | Error handling throughout app |
| Week 8 | Fix CORS configuration | Proper origin-based CORS |
| Week 8 | Add CSRF protection | All state-changing routes protected |
| Week 9 | Add image optimization | Optimized images throughout |
| Week 9 | Add sitemap and robots.txt | SEO infrastructure in place |
| Week 10 | Configure CORS and CSRF | Security audit passes |
| Week 10 | Final security audit | All vulnerabilities addressed |

**Success Criteria for Phase 3:**
- ✅ RTL layout is fully functional for Arabic pages
- ✅ Admin and marketing pages have Arabic translations
- ✅ Global error boundary catches all unhandled errors
- ✅ CORS configuration uses specific origins
- ✅ CSRF protection on all state-changing routes
- ✅ Images are optimized with lazy loading
- ✅ Sitemap and robots.txt are deployed
- ✅ Security audit passes with no critical vulnerabilities
- ✅ Performance audit passes (LCP < 2.5s, CLS < 0.1)

### Phase 4: Polish and Future (Weeks 11-14)

**Goal:** Add polish features and prepare for scaling.

| Week | Task | Deliverable |
|------|------|-------------|
| Week 11 | Add SEO optimization | All meta tags and structured data |
| Week 11 | Add analytics integration | Tracking and reporting dashboard |
| Week 12 | Add audit log viewer | Admin can review audit history |
| Week 12 | Add user management page | Admin can manage all users |
| Week 13 | Add Docker configuration | Containerized deployment ready |
| Week 13 | Refactor duplicate permissions | Centralized permission system |
| Week 14 | Add design system documentation | Component library documented |
| Week 14 | Final polish and review | Production-ready launch |

**Success Criteria for Phase 4:**
- ✅ SEO optimization is complete
- ✅ Analytics tracking is operational
- ✅ Audit log viewer is functional in admin panel
- ✅ User management page is operational
- ✅ Docker configuration is ready for deployment
- ✅ Permissions are refactored and centralized
- ✅ Design system documentation is complete
- ✅ All P0, P1, P2 items are completed and verified
- ✅ Application is production-ready for launch

---

## 6. Resource Requirements

### Team Composition

| Role | Count | Allocation | Notes |
|------|-------|------------|-------|
| **Tech Lead / Architect** | 1 | Full-time | Oversees all phases, reviews code |
| **Frontend Engineer** | 2 | Full-time | UI implementation, responsive design, i18n |
| **Backend Engineer** | 2 | Full-time | Edge functions, API routes, payment integration |
| **QA Engineer** | 1 | Full-time | E2E tests, unit tests, automation |
| **DevOps Engineer** | 1 | Part-time (Weeks 1-3, 11-13) | Deployment, infrastructure, Docker |
| **Security Engineer** | 1 | Part-time (Weeks 8-9) | CSRF, CORS, security audit |
| **Designer** | 1 | Part-time (Weeks 3-7) | RTL design, mobile responsive, design system |

### Total Effort Estimate

| Phase | Duration | Team Size | Total Person-Weeks |
|-------|----------|-----------|-------------------|
| Phase 1 (P0) | 2 weeks | 4-5 | 8-10 |
| Phase 2 (P1) | 4 weeks | 5-6 | 20-24 |
| Phase 3 (P2) | 4 weeks | 5-6 | 20-24 |镇 |
| Phase 4 (P3) | 4 weeks | 4-5 | 16-20 |
| **Total** | **14 weeks** | **4-6** | **64-78 person-weeks** |

### Infrastructure Costs

| Resource | Monthly Cost | Notes |
|----------|-------------|-------|
| Vercel Pro | $20-$50 | Hosting, Edge Functions |
| Supabase Pro | $50-$100 | Database, Auth, Storage, Realtime |
| Cloudflare | $0-$20 | CDN, DNS, Security |
| Provider APIs | Variable | Stripe, Twilio, Resend, Meta |
| **Total** | **$70-$190/month** | Estimated baseline |

### Tooling Requirements

- **Version Control:** GitHub/GitLab repository with branch protection
- **CI/CD:** GitHub Actions or Vercel CI for automated testing and deployment
- **Testing:** Vitest (unit), Playwright (E2E), Storybook (component)
- **Monitoring:** Sentry or similar for error tracking, Vercel Analytics for performance
- **Project Management:** Linear, Jira, or GitHub Projects for task tracking
- **Documentation:** Notion or GitHub Wiki for living documentation
- **Code Review:** GitHub Pull Requests with required reviewers

---

## 7. Success Criteria for Each Phase

### Phase 1 Success Criteria (Critical Infrastructure)

| Criterion | Verification Method | Pass Threshold |
|-----------|-------------------|----------------|
| Edge Functions deployed | Vercel dashboard | All 3 functions active |
| Slot generation working | Test API call | Returns non-empty array |
| Notification dispatch working | Test API call | Returns provider message ID |
| Job processing working | Test API call | Returns `{ processed: true }` with actual processing |
| Email verification enforced | Register test | User cannot access dashboard without verification |
| Authorization working | API call without token | Returns 401 Unauthorized |
| Environment variables configured | Startup verification | No missing variable errors |
| Deployment successful | Production URL | All pages load over HTTPS |
| Auto-confirm disabled | Supabase dashboard | Auto-confirm is off |

### Phase 2 Success Criteria (Core Features)

| Criterion | Verification Method | Pass Threshold |
|-----------|-------------------|----------------|
| Login/register functional | Manual test | User can register, verify, and login |
| E2E tests passing | CI pipeline | All 10+ scenarios pass |
| Unit test coverage | Coverage report | 80%+ across all packages |
| Mobile responsive | Browser testing | Works on 320px-1440px screens |
| Queue management functional | Manual test | Reception can manage queue |
| Doctor workspace functional | Manual test | Doctor can view schedule and patients |
| Payment providers configured | Test payment | All providers accept test payments |
| Retry mechanism working | Simulated failure | Failed messages retry automatically |
| Beta testers can complete booking | User testing | End-to-end booking flow works |

### Phase 3 Success Criteria (Production Hardening)

| Criterion | Verification Method | Pass Threshold |
|-----------|-------------------|----------------|
| RTL layout correct | Visual inspection | Arabic pages render correctly |
| i18n complete | Translation check | All pages have Arabic text |
| Error boundary catches errors | Simulated crash | Error page displayed, not crash |
| CORS configuration correct | API call from allowed origin | 200 OK; from blocked origin: 403 |
| CSRF protection active | CSRF test | State-changing requests rejected without token |
| Image optimization | Lighthouse audit | Images are optimized, lazy loaded |
| Sitemap/robots.txt | HTTP request | Files exist and are valid |
| Security audit passes | Security scanner | No critical vulnerabilities |
| Performance audit passes | Lighthouse audit | LCP < 2.5s, CLS < 0.1, FID < 100ms |

### Phase 4 Success Criteria (Polish and Future)

| Criterion | Verification Method | Pass Threshold |
|-----------|-------------------|----------------|
| SEO optimization | SEO audit | All pages have proper meta tags |
| Analytics tracking | Analytics dashboard | Events are tracked correctly |
| Audit log viewer | Manual test | Admin can view and filter audit logs |
| User management | Manual test | Admin can manage users |
| Docker configuration | Build test | Docker image builds successfully |
| Permissions refactored | Code review | No duplicate permission logic |
| Design system documented | Documentation review | All components documented |
| Production launch | Go/No-Go meeting | All P0-P2 criteria met |

---

## Go/No-Go Decision Points

| Checkpoint | Decision | Criteria |
|-----------|----------|----------|
| **End of Phase 1** | Go/No-Go | All Edge Functions working, auth functional, deployed |
| **End of Phase 2** | Go/No-Go | Beta features complete, E2E tests passing, payment working |
| **End of Phase 3** | Go/No-Go | Security audit passes, performance targets met, RTL working |
| **End of Phase 4** | Launch | All criteria met, stakeholder sign-off |

---

## Risk Assessment

| Risk | Probability | Impact | Mitigation |
|------|------------|--------|------------|
| Edge Function implementation takes longer than expected | Medium | High | Start implementation in Week 1, parallelize with auth fixes |
| Payment provider integration has unexpected issues | Low | High | Use test/sandbox mode extensively, have fallback providers |
| E2E tests are flaky | Medium | Medium | Invest in stable selectors, use proper wait conditions |
| RTL issues are more extensive than expected | Medium | Medium | Allocate extra time in Phase 3, use automated RTL testing |
| Security vulnerabilities found in audit | Medium | High | Budget extra time in Phase 3 for remediation |
| Team member availability issues | Medium | High | Cross-train team members, maintain documentation |
| Provider API changes break integration | Low | Medium | Monitor provider changelogs, use API versioning |

---

*End of Repair Roadmap*
