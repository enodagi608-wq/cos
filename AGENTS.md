# COS — Clinic Operating System

## Agent Instructions

### Project Overview
COS is a multi-tenant SaaS platform for clinic management. Next.js 15 + Supabase + PostgreSQL.

### Tech Stack
- Frontend: Next.js 15, React 19, TypeScript, Tailwind CSS v4, TanStack Query
- Backend: Supabase (PostgreSQL, Auth, Storage, Realtime, Edge Functions)
- Hosting: Hostinger Node.js (apps) + Supabase Cloud (backend) + Cloudflare (DNS/WAF/SSL)
- DNS/Security: Cloudflare

### Repository Structure
- `apps/web` — Main COS application (dashboard, reception, doctor, patient)
- `apps/admin` — SaaS admin panel (super admin)
- `apps/marketing` — Public marketing website
- `packages/shared` — Shared types, validators, constants
- `packages/communication` — Provider abstraction (WhatsApp, Email, SMS)
- `packages/ai` — AI foundation (future)
- `packages/payments` — Payment provider abstraction (Stripe, MyFatoorah, PayMob, Tap)
- `supabase/` — Migrations, Edge Functions, config

### Database
- 20 migrations in `supabase/migrations/`
- RLS enforced on all business tables
- UUID primary keys, soft delete, immutable audit logs

### Important Rules
- Never bypass RLS or permission checks
- All timestamps stored in UTC, displayed in clinic timezone
- Arabic RTL + English LTR from day one
- Sensitive data access logged in `data_access_logs`
- No double-booking (database exclusion constraint)
- AI can only recommend — never modify data without human approval

### Commands
- `npm run dev` — Start all apps in development
- `npm run build` — Build all apps
- `npm run typecheck` — TypeScript check across all packages
- `npm run lint` — ESLint across all packages
- `npm run test` — Run tests
- `npm run ci` — Full CI check (typecheck + lint + test)

### Deployment
- Target: Hostinger Node.js with `output: 'standalone'`
- Frontend: `apps/web` on Hostinger
- Supabase Edge Functions: `supabase/functions/`
- Database: Supabase Cloud
- DNS/SSL/WAF: Cloudflare

### Critical Security Notes
- `.env.local` and `.env.example` contain placeholder values only — must be filled with real credentials before deployment
- Edge Functions stubs exist for `process-job` and `send-notification` — need implementation
- `supabase/functions/webhooks/stripe/` is empty — Stripe webhooks handled by Next.js API route instead
- `supabase/functions/scheduling-engine/` is empty — scheduling is client-side
- CORS in Edge Functions uses configurable origin via `ALLOWED_ORIGIN` env var
- All API routes use `requireClinicAccess()` or `requireAuth()` for tenant isolation

### Testing
- 400+ tests in `@cos/web`
- 7 tests in `@cos/admin`
- All tests pass with `npm run test`
- Typecheck: 7/7 pass
- Lint: 0 errors, 9 warnings (all non-blocking)

### Verification Documents
- `docs/VERIFIED_P0_REPAIR_REGISTER.md` — P0-A verification register
- `docs/P0_B_LIVE_SECURITY_VERIFICATION.md` — Full security assessment
- `docs/P0_B_TEST_MATRIX.md` — 100-test matrix
- `docs/P0_B_REMAINING_RISKS.md` — 19 risks classified
- `docs/DEPLOYMENT_ARCHITECTURE_DECISION.md` — Hostinger deployment decision
- `docs/DEPLOYMENT_GUIDE.md` — Deployment instructions
- `docs/FINAL_RELEASE_REPORT.md` — Final release report
- `docs/FINAL_GO_LIVE_CHECKLIST.md` — Go-live checklist
