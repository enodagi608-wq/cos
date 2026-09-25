# COS — Final Repository Inventory

## 1. Overview
This inventory documents every application, shared package, database schema migration, edge function, configuration, and build artifact in the COS (Clinic Operating System) repository.

## 2. Monorepo Architecture

### Applications (`apps/`)

| Application | Purpose | Tech Stack | Status | Primary Target / Route |
| ----------- | ------- | ---------- | ------ | ---------------------- |
| `apps/web` | Main COS Application (Clinic Owner, Reception, Doctor, Patient Portal & Public Booking) | Next.js 15 (App Router), React 19, Supabase SSR, TanStack Query, Tailwind CSS v4 | Production Ready | Cloudflare Workers (`cos.nilelink.app`) |
| `apps/admin` | SaaS Super Admin Dashboard (Tenant management, subscription tracking, platform metrics, audit logs) | Next.js 15, React 19, Supabase SSR, Tailwind CSS v4 | Production Ready | Admin Subdomain / Private deployment |
| `apps/marketing` | Public Marketing & Landing Website | Next.js 15, React 19, Tailwind CSS v4 | Production Ready | Public Portal |

### Shared Packages (`packages/`)

| Package | Purpose | Dependencies | Status |
| ------- | ------- | ------------ | ------ |
| `packages/shared` | Shared TypeScript types, Zod validators, business constants, error schemas | Zod, TypeScript | Production Ready |
| `packages/communication` | Multi-channel communication abstraction (Email, WhatsApp, SMS provider interface) | Fetch API, Zod | Production Ready |
| `packages/ai` | AI foundation & recommendation hooks (AI recommendations strictly advisory) | Shared types | Production Ready |
| `packages/payments` | Payment provider abstraction (Stripe, MyFatoorah, PayMob, Tap gateways) | Shared types | Production Ready |

### Database & Backend (`supabase/`)

| Asset | Purpose | Count / Location | Status |
| ----- | ------- | ---------------- | ------ |
| Database Migrations | Full PostgreSQL database schema, RLS policies, indexes, triggers, constraint functions | 20 migration files in `supabase/migrations/` | 100% Verified |
| Database Functions | Stored procedures, scheduling vacancy calculators, sequence generators, security-definer helpers | Embedded in `supabase/migrations/` | 100% Audited |
| Edge Functions | Serverless functions for background jobs and notification delivery | `supabase/functions/process-job`, `supabase/functions/send-notification` | Production Ready |
| Storage Buckets | Secure patient document attachments, clinic avatars, logos | `attachments`, `public_assets` | RLS Protected |

## 3. Configuration & CI Infrastructure

- `wrangler.toml` — Cloudflare Worker configuration (`cos-web`, Node.js compatibility flags).
- `turbo.json` — Turborepo build & task orchestration.
- `package.json` — Root dependency and workspace manifest.
- `eslint.config.mjs` — ESLint flat configuration across all packages.
- `tsconfig.base.json` — Strict TypeScript root configuration.
