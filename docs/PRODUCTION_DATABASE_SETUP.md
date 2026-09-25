# COS — Production Database Setup Guide

## 1. Overview
This guide provides step-by-step instructions for establishing, migrating, and verifying the production Supabase PostgreSQL database for COS (Clinic Operating System).

## 2. Database Migration Architecture
The database schema consists of **20 sequential migrations** located in `supabase/migrations/`:

```
00001_initial_schema.sql
00002_rls_policies.sql
00003_indexing_performance.sql
00004_scheduling_constraints.sql
00005_audit_logging.sql
00006_notifications_schema.sql
...
00020_concurrency_and_exclusion_constraints.sql
```

## 3. Migration Procedure

### Prerequisites
1. Installed Supabase CLI (`supabase`).
2. Production Supabase Project Reference ID.
3. Access to DB connection string or Supabase Access Token.

### Execution Commands

```bash
# 1. Login to Supabase CLI
npx supabase login

# 2. Link local repo to production Supabase project
npx supabase link --project-ref <your-project-ref>

# 3. Push migrations to production database
npx supabase db push

# 4. Verify migration history status
npx supabase migration list
```

## 4. Verification Checklist

1. **Table Count**: 32 business tables created.
2. **RLS Status**: RLS enabled on 100% of tables.
3. **Exclusion Constraints**: `prevent_overlapping_appointments` exclusion constraint active.
4. **Triggers**: Immutable audit log triggers active on `appointments`, `patients`, and `medical_records`.
5. **Storage Buckets**: `attachments` and `public_assets` buckets created with active RLS.
