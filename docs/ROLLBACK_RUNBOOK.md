# COS — Rollback Runbook

## 1. Trigger Conditions
A rollback should be initiated immediately if:
- Critical P0 tenant isolation failure is observed.
- High error rate (>2%) on production Worker routes.
- Database connection failure affecting scheduling or auth.

## 2. Cloudflare Worker Rollback Procedure

```bash
# 1. List recent deployments to identify target deployment ID
npx wrangler deployments list --env production

# 2. Roll back Cloudflare Worker to previous stable deployment ID
npx wrangler rollback <previous-deployment-id> --env production
```

## 3. Database Migration Rollback Procedure

```bash
# 1. Inspect migration status
npx supabase migration list

# 2. Revert down migration script (if schema change is breaking)
npx supabase db repair --status reverted <migration-version>
```

## 4. Post-Rollback Smoke Verification
- Confirm `https://cos.nilelink.app` serves previous stable release version.
- Validate auth login and public booking functionality.
