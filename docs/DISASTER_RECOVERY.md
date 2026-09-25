# COS — Disaster Recovery Plan

## 1. Objectives
- **RPO (Recovery Point Objective)**: < 1 hour (Automated Point-In-Time DB backups).
- **RTO (Recovery Time Objective)**: < 15 minutes (Instant Worker rollback / Multi-region edge deployment).

## 2. Risk Scenarios & Mitigations

| Scenario | Severity | Primary Mitigation Strategy |
| -------- | -------- | --------------------------- |
| **Cloudflare Region Outage** | Medium | Cloudflare Workers automatically route traffic to alternative nearest PoP. |
| **Supabase DB Outage** | High | Enable Point-in-Time-Recovery (PITR) & Read Replicas in Supabase Dashboard. |
| **Secret / Key Compromise** | Critical | Rotate secrets via `npx wrangler secret put <NAME>` and Supabase Auth Secrets. |
| **Notification Gateway Failure** | Low | Provider abstraction layer automatically retries and logs failures without throwing unhandled UI exceptions. |

## 3. Contact & Incident Response Procedure
1. Declare P1/P0 Incident.
2. Freeze non-essential API routes.
3. Switch DNS/Worker to Maintenance mode if DB restoration is required.
