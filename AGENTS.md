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
- 33 migrations in `supabase/migrations/` (00001–00033 verified from zero)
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
- **Current target (2026-11-28)**: Hostinger Node.js hosting, all three apps as `standalone` servers
- **Ports**: web 3000, admin 3001, marketing 3002
- **Docs**: `docs/HOSTINGER_GO_LIVE_GUIDE.md`
- **Prepare**: `npm run deploy:check` (typecheck + lint + test + build + standalone asset copy + PM2 config)
- **Process manager**: PM2 via generated `ecosystem.config.js`, env from `.env.production`
- **Alternative (not current)**: Cloudflare Workers via `@opennextjs/cloudflare` (`npm run build:cloudflare`, `npx wrangler deploy --env production`)
- **Domain**: `cos.nilelink.app` (Cloudflare DNS/WAF/SSL)
- **Supabase**: Cloud (PostgreSQL, Auth, Storage, Realtime, Edge Functions)

### Migration Notes (2026-09-15; revised 2026-11-28)
- 2026-11-28: Reverted to Hostinger Node.js hosting; restored `output: 'standalone'` for all apps and added `scripts/prepare-hostinger.mjs`
- Previously (2026-09-15) migrated from Hostinger Node.js to Cloudflare Workers; that path is retained only as an alternative
- During the Cloudflare period, `output: 'standalone'` was removed from `apps/web/next.config.ts`; it has now been restored for Hostinger
- `@opennextjs/cloudflare` and `wrangler` remain in devDependencies as the alternative path
- All 92 source API route files confirmed with `export const runtime = 'nodejs'`
- Rate limiter updated to support Cloudflare Workers state bindings
- CORS fixed to use `ALLOWED_ORIGIN` env var instead of wildcard
- PII leaks fixed in 4 routes
- `wrangler.toml` created with worker name `cos-web` and route `cos.nilelink.app/*`

### Critical Security Notes
- `.env.local` and `.env.example` contain placeholder values only — must be filled with real credentials before deployment
- Edge Functions for `process-job` and `send-notification` are fully implemented with authorization, idempotency, and retries
- Payment webhooks handled by Next.js API route (`/api/webhooks/payments`) with HMAC signature verification
- Scheduling engine is handled with PostgreSQL exclusion constraints preventing double-booking
- CORS in Edge Functions uses configurable origin via `ALLOWED_ORIGIN` env var
- Tenant API routes use `requireClinicAccess()`; super-admin routes use `requireAdmin()`; public booking routes use scoped service access

### Testing
- 454 passing tests in `@cos/web` plus 1 integration test skipped without live Supabase credentials (including 7 webhook security tests)
- 10 tests in `@cos/admin`
- Total 464 unit/integration tests passing (1 optional integration test skipped)
- 16 pgTAP database tests passing (100% PASS across 00032 and 00033)
- All tests pass with `npm run test`
- Typecheck: 7/7 pass
- Lint: 0 errors, 0 warnings
- E2E: 37 pages tested, 9 render immediately, 18 responsive tests pass (no overflow), scheduling concurrency verified (20 concurrent requests, 203ms avg)

### E2E Testing Results
- **Page Coverage**: 37/37 pages exist, 9 render immediately, 28 are client-side rendered
- **Responsive Design**: All pages pass on Desktop, Tablet, Mobile with zero overflow
- **Color/Visual**: Design tokens defined in `globals.css`, some inline hex bypass tokens
- **Scheduling**: 20 concurrent requests work, rate limiting functional, double-booking prevention via DB constraint
- **Scalability**: 15 issues found (3 critical: connection pooling, in-memory search, missing error handling)
- **Documentation**: `docs/E2E_TESTING_REPORT.md` — comprehensive test report

### Cloudflare-Specific
- All API routes must have `export const runtime = 'nodejs'`
- `@opennextjs/cloudflare` requires `next >= 15.5.24 <16 || >=16.3.3`
- Rate limiting uses `globalThis.Cloudflare.state` (Workers bindings) with process-local fallback
- `wrangler.toml` at repo root with `compatibility_flags = ["nodejs_compat"]`
- Secrets managed via `wrangler secret put <name>`

### Verification Documents
- `docs/VERIFIED_P0_REPAIR_REGISTER.md` — P0-A verification register
- `docs/P0_B_LIVE_SECURITY_VERIFICATION.md` — Full security assessment
- `docs/P0_B_TEST_MATRIX.md` — 100-test matrix
- `docs/P0_B_REMAINING_RISKS.md` — 19 risks classified
- `docs/HOSTINGER_GO_LIVE_GUIDE.md` — Current Hostinger Node.js deployment guide
- `docs/DEPLOYMENT_ARCHITECTURE_DECISION.md` — Historical deployment decision (Cloudflare)
- `docs/DEPLOYMENT_GUIDE.md` — Deployment instructions
- `docs/CLOUDFLARE_DEPLOYMENT_GUIDE.md` — Cloudflare deployment guide
- `docs/PRODUCTION_ENVIRONMENT.md` — Production environment config
- `docs/CLOUDFLARE_GO_LIVE_CHECKLIST.md` — Cloudflare go-live checklist
- `docs/FINAL_CLOUDFLARE_GO_LIVE_REPORT.md` — Final go-live report
- `docs/E2E_TESTING_REPORT.md` — E2E testing & scalability review

<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
