# COS — Go-Live Runbook

## 1. Overview
This runbook defines the exact operational procedure for launching COS to production on Cloudflare Workers and Supabase Cloud under `https://cos.nilelink.app`.

## 2. Pre-Deployment Phase (-2 Hours)

1. Run complete verification suite:
   ```bash
   npm run ci
   ```
2. Build Cloudflare Worker bundle:
   ```bash
   npm run build:cloudflare
   ```
3. Verify environment secrets on Cloudflare:
   ```bash
   npx wrangler secret list --env production
   ```
4. Verify Supabase Database migrations are up to date:
   ```bash
   npx supabase migration list
   ```

## 3. Deployment Execution Phase (0 Hour)

1. Deploy Worker to Cloudflare:
   ```bash
   npx wrangler deploy --env production
   ```
2. Bind Custom Domain (`cos.nilelink.app`) in Cloudflare Dashboard:
   - Worker Name: `cos-web`
   - Route: `cos.nilelink.app/*`
   - SSL/TLS Mode: Full (Strict)

## 4. Post-Deployment Smoke Test (T+15 Minutes)

1. Access `https://cos.nilelink.app`
2. Test Public Clinic Page loading: `https://cos.nilelink.app/clinic/demo-clinic`
3. Test Appointment Slot Search and Booking Submission.
4. Log into Owner Dashboard and Reception Workspace.
5. Verify audit logs record test actions in Supabase.
