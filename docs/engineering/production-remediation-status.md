# COS Production Remediation Status

**Project status: BLOCKED**  
**Evidence captured:** 2026-09-29  
**Scope of this record:** initial, read-only repository and local-tooling inventory. No database was queried or modified.

## Gate Summary

| Gate                                                            | Status      | Evidence                                                                                                                            |
| --------------------------------------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 0. Evidence preservation                                        | PASS        | Starting Git state and local environment inventory recorded below before this file was added. Existing changes were left untouched. |
| 1. Environment/migration reality                                | BLOCKED     | A Supabase project is linked locally, but its environment and applied migration history are unknown. Do not modify it.              |
| 2. Clean disposable database bootstrap                          | BLOCKED     | No local PostgreSQL/Supabase runtime was found on Windows or WSL. Migration execution has not been attempted.                       |
| 3. Authoritative schema contract                                | NOT STARTED | Depends on a successfully bootstrapped database.                                                                                    |
| 4. Identity model                                               | NOT STARTED | Static work exists in uncommitted migrations; no database verification.                                                             |
| 5. Tenant isolation + RLS                                       | NOT STARTED | No DB-backed evidence.                                                                                                              |
| 6. RBAC / authorization                                         | NOT STARTED | No DB-backed evidence.                                                                                                              |
| 7-17. Business flows, tests, deployment, recovery, final review | NOT STARTED | No objective gate evidence gathered in this initial checkpoint.                                                                     |

**Production decision: BLOCKED.** This record does not establish that each repository finding is exploitable in the linked live environment.

## Starting Git State

- Branch: `main`, tracking `origin/main`.
- Starting HEAD: `8474d09203eeea0d2ce89a019cd54ac840491d6a` (`Initial COS project setup`).
- Remote: `origin` at `https://github.com/Alnajaar/cos.git`.
- Existing refs: `backup/before-cos-security-reconciliation` and `agents/security-review-cos-migration-00021` point to the starting HEAD; `backup/agent-session-history` points to `5bdb6f1`.
- Starting tracked diff: 10 files, 248 insertions and 80 deletions (`git diff --stat`). This does not include untracked files.
- Starting untracked paths:
  - `apps/web/src/app/api/clinics/route.ts`
  - `apps/web/src/lib/security/__tests__/migration-00022.test.ts`
  - `supabase/migrations/00021_identity_and_rls_fixes.sql`
  - `supabase/migrations/00022_security_boundary_fixes.sql`
- Starting modified tracked paths:
  - `apps/admin/src/lib/admin/auth.ts`
  - `apps/admin/src/middleware.ts`
  - `apps/web/src/app/(auth)/register/page.tsx`
  - `apps/web/src/app/api/public/auth/route.ts`
  - `apps/web/src/lib/api/utils.ts`
  - `apps/web/src/lib/billing/usage.ts`
  - `apps/web/src/lib/public/profile.ts`
  - `package-lock.json`
  - `package.json`
  - `supabase/config.toml`

These changes predate this record and are preserved as working-tree changes; no reset, clean, checkout, stash, commit, or branch operation was performed.

## Repository Inventory

- Supabase migrations present: `00001_extensions.sql` through `00022_security_boundary_fixes.sql` (22 files; latest is `00022`).
- Supabase config: `supabase/config.toml`; auth and storage are enabled in local config. No remote configuration was changed.
- Root package scripts include `typecheck`, `lint`, `test`, `test:e2e`, `format:check`, and `ci`. The DB migration script is `db:migrate` and runs `supabase db push`; it must not be used against the linked project.
- The repository has a source-inspection test for migration `00022` at `apps/web/src/lib/security/__tests__/migration-00022.test.ts`. Its assertions inspect SQL text; this is not database-backed security evidence.
- Environment files found: `.env.example` and ignored `.env.local`. Only variable names were inventoried; `.env.local` values were not read or recorded.
- Variable names in `.env.example` and `.env.local`: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID`, `META_WHATSAPP_WEBHOOK_SECRET`, `META_WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_AUTH_REDIRECT_URL`, `NEXT_PUBLIC_ENABLE_CHAT`, `NEXT_PUBLIC_ENABLE_DEMO_MODE`, `NEXT_PUBLIC_SITE_NAME`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `RESEND_API_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL`, `WHATSAPP_API_KEY`, `WHATSAPP_BUSINESS_ACCOUNT_ID`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_PROVIDER`.
- Node.js and npm are available. `node_modules` is absent. Supabase CLI is listed in the existing uncommitted `package.json`/lockfile changes but is not installed locally or on PATH.

## Verification After Dependency Install

- `npm ci`: completed successfully; installed 812 packages. It reported 15 total advisories (9 moderate, 5 high, 1 critical) and install-script approval warnings. No automatic audit fix was run.
- `npx supabase --version`: `2.118.0`.
- `npm run test --workspace=@cos/web -- src/lib/security/__tests__/migration-00022.test.ts`: PASS, 1 file and 7 tests. This is a source-inspection test only, not execution against PostgreSQL.
- `npm run typecheck --workspace=@cos/web`: completed with no diagnostics.
- `npm run lint --workspace=@cos/web`: 0 errors, 11 warnings.
- `npm audit --omit=dev --workspace=@cos/web --audit-level=moderate`: FAIL, 4 production dependency advisories (2 moderate, 2 high), involving `next-intl`, `next`, `postcss`, and `nanoid`. No dependency changes were made in response.
- `npm test`: PASS, 2 workspace tasks; 28 web test files / 407 tests and 1 admin test file / 7 tests passed.
- `npm run typecheck`: PASS, all 7 workspaces.
- `npm run lint`: completed, 0 errors and 11 warnings in the web workspace.
- `npm run format:check`: FAIL, Prettier reports 306 files not formatted. No mass-format was applied.
- `git diff --check`: PASS; no whitespace errors were emitted.
- `npm run build`: PASS, marketing, admin, and web build tasks all succeeded. Web build reported 11 lint warnings; all three builds compiled and generated their routes.
- No database migration command, database-backed security suite, E2E suite, remote query, or deployment was run.

## Current Gate State

- Gate 0 — Evidence preservation: **PASS**. Initial tracked/untracked worktree state, starting commit, refs, remote, migration inventory, safe environment-variable names, and available local tooling are recorded. No prior user changes were overwritten or discarded.
- Gate 1 — Environment/migration reality: **BLOCKED**. A linked remote exists, but its environment and migration history remain unknown. Classification is **UNKNOWN — DO NOT MODIFY**.
- Gate 2 — Clean disposable database bootstrap: **BLOCKED**. No usable local database/container runtime is installed. No migration was executed, so syntax and dependency findings remain static only.
- Gates 3-17: **NOT STARTED / NOT VERIFIED**. Passing application checks do not substitute for database, security, E2E, staging, backup, or restore evidence.

## Current Worktree Note

The only file created by this checkpoint is this status record. `npm ci` populated ignored `node_modules`; it did not change tracked manifests or remove any of the initially recorded modified/untracked files. Recheck `git status` before subsequent phases.

## Environment and Migration Reality

- Local Supabase linkage metadata exists under ignored `supabase/.temp/` (`project-ref` and `linked-project.json`). The linked project identity is intentionally not copied into this record.
- Linked project classification: **UNKNOWN — DO NOT MODIFY**. Available local metadata does not prove development, staging, or production status.
- Applied migration history for any persistent database: **UNKNOWN / NOT VERIFIED**. No remote migration-history command was run, and no database was contacted.
- No local PostgreSQL service or `psql`/`postgres` executable was found on Windows.
- WSL Ubuntu is installed, but the checked distribution has no `docker`, `psql`, or `postgres` executable and no Docker socket.
- Disposable database availability: **NOT AVAILABLE in the inspected local tooling**. Do not edit historical migrations on the assumption that they are disposable.

## Initial Migration Findings (Static Only)

- `00007_medical_domain.sql` declares `medical_records.appointment_id` and `attachments.appointment_id` foreign keys to `appointments` before `00008_scheduling_engine.sql` creates `appointments`. This ordering needs an actual clean-bootstrap reproduction before repair.
- `00020_p0_rls_fixes.sql` contains an outer `DO $$ ... $$` block with an inner function body also delimited by `$$`. This appears to terminate the outer dollar-quoted block early; PostgreSQL execution has not been used to reproduce it.
- `00021` and `00022` are untracked existing work and have not been altered. Their correctness, dependencies, ownership, grants, and runtime behavior remain unverified.

## Next Safe Action

Make a disposable PostgreSQL/Supabase runtime available without connecting it to the linked project. Then run the complete migration chain from zero and capture actual PostgreSQL errors and catalog evidence. Until that exists, Gates 1 and 2 remain blocked and no migration repair should be applied to any persistent database.

## Gate 2 Attempt (2026-09-30)

### Runtime

- `npx supabase --version`: `2.118.0`.
- `docker --version` and `docker compose version`: both fail because `docker` is not found on Windows PATH.
- `psql --version` and `postgres --version`: both fail because the commands are not found on Windows PATH.
- Docker Desktop service/process checks returned no installed/running service or process; common Docker Desktop executable locations do not exist.
- `wsl --status`: default distribution Ubuntu, WSL version 2. `wsl --list --verbose`: Ubuntu is stopped.
- WSL checks found no `docker`, `dockerd`, `psql`, `postgres`, or `pg_ctl` executable and no `/var/run/docker.sock`.
- WSL package index lists PostgreSQL candidate `18+290ubuntu1` and Docker Engine candidate `29.1.3-0ubuntu4.1`; neither is installed. `sudo -n true` reports authentication/privilege is required, so no OS packages or services were installed or started.
- `npx supabase start`: **BLOCKED**, error `DockerLifecycleInspectError: docker: command not found (podman also not found)`. No remote project was targeted.
- `npx supabase db push --help` documents `--db-url`, `--local`, and `--linked`. This documents CLI options only; no database URL was supplied and no database operation was run.

### Database and Migration Result

- Runtime type: **none available**. A plain PostgreSQL package is available in the WSL package index but is not installed; a PostgreSQL-only instance would not provide the Supabase Auth `auth` schema/services used by the project migrations.
- Database host/name/version: **not created / not applicable**.
- Supabase config inspected: `supabase/config.toml` enables local auth and storage.
- Migration directory inspected: 22 migrations, `00001_extensions.sql` through `00022_security_boundary_fixes.sql`.
- First failing migration and SQL error: **none observed; migration execution did not start**.
- Repairs: **none**. Historical migrations and the existing untracked `00021`/`00022` were not modified.
- `00021`: **NOT RUN**. `00022`: **NOT RUN**.
- Fresh bootstrap: **NOT RUN**. Second bootstrap: **NOT RUN**.
- Functions, triggers, policies, grants, ownership, and database structure: **NOT VERIFIED**.

### Gate Decision

**Gate 2: BLOCKED.** Exact missing dependency: a locally accessible Docker Engine with Compose, or an already provisioned local Supabase runtime. WSL can host packages in principle, but this session cannot install/start system services because privilege authentication is required; PostgreSQL alone would not prove the Supabase migration chain. No linked/remote database was contacted or modified. Production status remains **BLOCKED**.

### Production Dependency Audit Snapshot

- Command: `npm audit --omit=dev --workspace=@cos/web --json`; exit code 1. Summary: 4 vulnerable packages (2 moderate, 2 high). No dependency changes were made.
- `nanoid@3.3.16` (transitive, high): affected range `<3.3.18`; the advisory is fixed at `3.3.18` or later.
- `next@15.5.25` (direct, moderate aggregate via PostCSS): affected range `9.3.4-canary.0` through `16.3.0-preview.10`; npm reports `16.3.7` as a major-version fix.
- `next-intl@3.26.5` (direct, moderate): open-redirect advisory range `<4.9.1`; prototype-pollution advisory range `<=4.9.1`. npm reports `4.14.8` as a major-version fix.
- Nested `next/node_modules/postcss@8.4.31` (transitive, high aggregate): affected range `<=8.5.22`; npm reports updating Next to `16.3.7` as the available major-version remediation. Top-level `postcss@8.5.25` is outside the reported affected range.
- This inventory is evidence only; no automatic or manual dependency remediation was attempted during Gate 2.

### Docker Desktop Install Handoff (2026-09-30)

- Rechecked `docker`, `docker-compose`, Docker Desktop processes/services, common install paths, and registered packages: Docker Desktop is not installed or running.
- Current PowerShell process is not elevated as administrator. `winget` is available.
- `winget show --id Docker.DockerDesktop --exact --accept-source-agreements`: package `Docker.DockerDesktop` version `4.93.0`, distributed as an EXE installer.
- Installation was not attempted because it requires administrator approval. No UAC/elevation prompt was triggered and no installer was launched.
- Handoff required: a Windows administrator must install Docker Desktop with WSL2 support and enable Ubuntu WSL integration. Afterward, verify Docker Engine/Compose from both PowerShell and Ubuntu before retrying `npx supabase start`.
- Gate 2 remains **BLOCKED**; no database or migration result changed.

### Local Docker and Migration Bootstrap (2026-09-30)

#### Runtime and isolation

- Docker Desktop installation was completed by the user with `winget`; installed app version is `4.93.0`.
- Docker Engine: `29.8.1`; Compose: `v5.5.1`; selected context: `desktop-linux`; Docker Desktop status reported `running`.
- Ubuntu WSL2 is running, but `docker`, `docker compose`, and `docker info` are not available inside Ubuntu. The `docker-desktop` WSL distribution is running. WSL integration is **NOT VERIFIED/NOT AVAILABLE** for Ubuntu.
- Supabase was started from PowerShell using the installed CLI; the existing PowerShell session needed a process-only PATH addition to resolve Docker. No persistent PATH setting was changed.
- The CLI reported local URLs on `127.0.0.1`, and the database URL was `postgresql://postgres:postgres@127.0.0.1:54322/postgres`; no generated key values are retained here.
- **Network safety issue:** `docker ps` showed database/API/Studio/Mailpit/analytics ports published on `0.0.0.0` and `::`. Windows Firewall profiles were all disabled. Docker's official port-publishing documentation warns wildcard-published ports are exposed on host interfaces. The local stack was stopped immediately with `npx supabase stop`; afterward `docker ps -a` showed no containers and the Supabase listening ports had no listeners.
- A dedicated temporary bridge with `com.docker.network.bridge.host_binding_ipv4=127.0.0.1` did not enforce loopback binding in Docker Desktop: the probe still bound `0.0.0.0` and `::`. The probe container and bridge were removed. No global Docker daemon settings, firewall settings, or WSL configuration were changed.
- The current PowerShell token is not elevated, so no firewall or Docker Engine-wide configuration change was attempted. The Supabase runtime is currently **STOPPED**.

#### Migration result

- Initial fresh local bootstrap reproduced the `00007` failure: SQLSTATE `42P01`, statement 13, `CREATE TABLE medical_records`, because `appointments` had not yet been created.
- `00007` now creates `medical_records` and `attachments` without the appointment FK columns. `00008`, immediately after creating `appointments`, adds `medical_records.appointment_id` and `attachments.appointment_id` with their original nullability and delete behavior (`ON DELETE SET NULL` for attachments).
- The next fresh bootstrap reached `00020` and reproduced SQLSTATE `42601` at statement 32, `syntax error at or near "SELECT"`. The `AS $$` function-body delimiter prematurely closed the outer `DO $$` block. The inner function body now uses `$function$`.
- Following that correction, a fresh local `npx supabase start` applied migrations `00001` through `00022` in order and seeded the local database. `npx supabase migration list --local` listed all 22 versions through `00022`.
- PostgreSQL server version: `17.6`; database: `postgres`; host was loopback `127.0.0.1` inside the local Docker Desktop context.
- `00021`: **PASS — executed successfully in the local disposable database**.
- `00022`: **PASS — executed successfully in the local disposable database**.
- Fresh bootstrap #1: **PASS — migrations `00001`–`00022` executed from a new local database container**.
- Fresh bootstrap #2: **NOT RUN**. The stack was stopped to eliminate wildcard-bound listeners while Windows Firewall is disabled.

#### Local catalog evidence

- Required tables verified present: `users`, `clinics`, `clinic_users`, `patients`, `doctors`, `services`, `service_categories`, `doctor_services`, `working_hours`, `holidays`, `appointments`, `appointment_status_history`, `appointment_reschedule_history`, `audit_logs`, `data_access_logs`, and `subscriptions`.
- Verified helper functions include `private.get_current_user_id`, `private.get_my_clinic_memberships`, role/platform helpers, `private.appointment_references_match_clinic`, `private.patient_appointment_matches_clinic`, `private.is_current_doctor`, `private.protect_patient_tenant_and_identity`, `public.set_active_clinic`, and `public.get_current_clinic_id`.
- Catalog results showed the inspected helpers owned by `postgres`; membership and policy helpers were `SECURITY DEFINER` with `search_path=pg_catalog, pg_temp` and `row_security=off`. The patient protection trigger function was not `SECURITY DEFINER` and used the same explicit search path.
- Required-table RLS flags were true for 13 tables; RLS was false for `appointment_reschedule_history`, `appointment_status_history`, `doctor_services`, and `service_categories`. The catalog counted 125 policies. This is recorded as a finding, not a policy redesign during Gate 2.
- Trigger existence, detailed FK/unique/check/index inventory, and function EXECUTE grants were **NOT VERIFIED** in catalog queries. Migration execution alone is not proof of those individual properties.
- One optional service, `supabase_vector_cos`, was restarting while the local stack otherwise reported successful startup. The stack has since been stopped.

#### Current Gate Decision and next prerequisite

**Gate 2 remains BLOCKED.** The migration chain passed one fresh local bootstrap and both `00021`/`00022` executed, but a second clean bootstrap remains outstanding. The verified Docker Desktop port behavior is wildcard-bound, Ubuntu WSL integration is unavailable, and Windows Firewall profiles are disabled. Before restarting Supabase, establish an approved host-level control that makes its ports loopback-only (for example, an administrator-managed firewall configuration or an explicitly approved Docker Engine binding configuration). Then verify loopback-only bindings, enable/test Ubuntu WSL integration if required, and run the second fresh bootstrap. No remote database was contacted or modified; persistent migration history remains **UNKNOWN — DO NOT MODIFY**. Production status remains **BLOCKED**.

### Host Safety Recheck (2026-10-01)

- Windows Firewall profiles are now enabled with inbound default `Block` for Domain, Private, and Public profiles.
- The current process is still not elevated as administrator.
- `npx supabase start` restored the local disposable stack, but actual listeners remained wildcard-bound: `::` on ports `54321` through `54327`; Docker mappings also reported `0.0.0.0`/`::`.
- Because the required safe state is loopback-only binding, firewall containment alone was not accepted as proof. The stack was stopped again with `npx supabase stop`; no second bootstrap or local reset was run.
- Remaining administrator action: configure Docker Desktop/Engine to bind Supabase ports only to `127.0.0.1`/`::1`, then verify with `Get-NetTCPConnection` before restarting Supabase.

### Gate 2 Completion Attempt (2026-10-01)

#### Host and local runtime

- Windows Firewall recheck: Domain, Private, and Public profiles enabled; each has `DefaultInboundAction=Block`.
- Administrator token in the coding session remained false; no firewall or Docker-wide configuration was changed.
- Docker had no unexpected containers before startup. Supabase started locally only; actual listeners remained `::` alongside Docker's `0.0.0.0`/`::` mappings. This is accepted as locally contained by the administrator-established inbound-default-block firewall, but it is not loopback-only binding.
- Supabase was stopped after evidence capture. No local Supabase ports remain listening.
- No remote/linked Supabase command was run; no remote database was contacted or modified.

#### Second disposable bootstrap

- `npx supabase db reset --local --no-seed --yes`: **PASS**.
- Applied in order with no failures: `00001` through `000024`.
- `npx supabase migration list --local`: **PASS**, all local versions `00001`–`00024` present.
- PostgreSQL version: `17.6`; local database: `postgres`.
- `00021`: **PASS**. `00022`: **PASS**. `00023`: **PASS**. `00024`: **PASS**.
- Bootstrap #2: **PASS for the disposable local database**. The source now contains forward migrations `00023` and `00024`; no persistent migration history was assumed or altered.

#### Catalog evidence

- Actual catalog counts: 57 public tables, 133 RLS policies, 22 triggers, and 137 public indexes.
- All four formerly unprotected tables now have `relrowsecurity=true`: `appointment_reschedule_history`, `appointment_status_history`, `doctor_services`, and `service_categories`.
- Their ACLs now retain direct access for `postgres` and `service_role`; `anon` and `authenticated` no longer have table ACL entries. Eight authenticated policies exist across the four tables: clinic-scoped SELECT/INSERT for both history tables, clinic-scoped SELECT/manage for `doctor_services`, and clinic-scoped SELECT/manage for `service_categories`.
- Security-definer audit: trigger-only `public.enforce_review_eligibility`, `public.log_super_admin_access`, and `public.handle_new_auth_user` now have explicit `search_path=pg_catalog, public, auth, pg_temp`; their direct EXECUTE grants are limited to `postgres`. The broader private helper functions remain owned by `postgres`, use explicit `search_path=pg_catalog, pg_temp` and `row_security=off`, and grant EXECUTE only where policy predicates require it. `public.create_clinic_for_current_user` remains executable by authenticated/service_role by design; `public.increment_usage_counter` remains service_role-only.
- Database triggers verified: 22 local triggers, including auth-user creation, patient identity/tenant protection, appointment/medical-record/patient access logging, and review eligibility.
- Vector classification: **OPTIONAL FOR MIGRATION/SCHEMA VERIFICATION; UNHEALTHY FOR LOCAL ANALYTICS**. Logs show Vector starts and healthchecks, then stops because its Docker-log source cannot connect to the Docker daemon (`Connection refused`). Migrations do not depend on Vector; analytics/log ingestion remains unverified.
- `supabase/.branches/_current_branch` remains generated CLI metadata containing `main`; it is not application source and was not deleted.

#### Gate 2 decision

**Gate 2: PASS for local migration/bootstrap and the verified catalog subset.** It is not a production-security approval. Remaining catalog work includes complete column/constraint/FK/index/policy/grant export and database-backed tenant/RBAC attack tests. Production status remains **BLOCKED** because broader identity, tenant isolation, RBAC, application/API contract, booking, billing, storage, notifications, E2E, recovery, and staging gates are not yet proven.

### Gate 2 Security Follow-up and Regression Evidence (2026-10-01)

- Confirmed from the local catalog that the four former RLS gaps had direct ACLs for `anon` and `authenticated` and no policies before `00023`; this was a confirmed database-boundary defect, not only a source inspection finding.
- Added `00023_rls_gap_fixes.sql` as a forward migration. It enables RLS, revokes direct client table ACLs, and adds tenant/related-object policies for service categories, doctor-service relationships, and append-only appointment history.
- Added `00024_security_definer_hardening.sql` as a forward migration. It sets explicit search paths for trigger-only `enforce_review_eligibility`, `log_super_admin_access`, and `handle_new_auth_user`, and removes direct API EXECUTE grants from those trigger-only functions.
- Fresh local reset after both additions: **PASS**, migrations `00001`–`000024` executed in order.
- Final local catalog after `00024`: 57 public tables, 133 policies, 22 triggers, 137 indexes; PostgreSQL `17.6`.
- Final four-table check: RLS enabled for all four; `anon` and `authenticated` table ACL entries absent; eight authenticated tenant/append policies present; only `postgres` and `service_role` retain table ACL entries.
- Final trigger-only function check: all three hardened functions owned by `postgres`, explicit `search_path=pg_catalog, public, auth, pg_temp`, and only `postgres` retains EXECUTE.
- Focused migration regression test: **PASS**, 7/7.
- Full unit suite: **PASS**, 414 tests (407 web, 7 admin).
- Workspace typecheck: **PASS**, 7/7 workspaces.
- Production dependency audit: **FAIL/KNOWN**, 4 advisories (2 moderate, 2 high); no dependency upgrades performed.
- Local Vector: **UNRESOLVED/OPTIONAL FOR MIGRATIONS**. It repeatedly starts, then stops because its Docker-log source cannot connect to the Docker daemon. Local analytics/log ingestion is not verified.
- Local Supabase was stopped after evidence capture; no containers or Supabase listeners remain.

### Release Gate Matrix (Current Evidence)

| Gate                             | Status                            | Evidence / blocker                                                                                                                                                       |
| -------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0. Evidence/repository integrity | PASS                              | Existing work preserved; diff checks pass.                                                                                                                               |
| 1. Application baseline          | PASS (historical/current partial) | Prior builds/tests/typechecks; current full tests/typecheck pass.                                                                                                        |
| 2. Local database bootstrap      | PASS                              | Fresh local reset through `00024`; `00021`/`00022` pass. Host firewall enabled/default-block; Docker ports remain wildcard-bound but local stack stopped after evidence. |
| 3. Schema/API contract           | NOT VERIFIED                      | Full catalog-to-route contract matrix not completed.                                                                                                                     |
| 4. Identity                      | NOT VERIFIED                      | Static fixes exist; full writer/reader and DB-backed identity tests not completed.                                                                                       |
| 5. Tenant isolation/RLS          | PARTIAL/BLOCKED                   | Four RLS gaps remediated locally; complete cross-tenant attack suite not run.                                                                                            |
| 6. RBAC                          | NOT VERIFIED                      | Full role matrix and DB/API tests not completed.                                                                                                                         |
| 7. Patient security              | NOT VERIFIED                      | Full patient lifecycle tests not completed.                                                                                                                              |
| 8. Scheduling/booking            | NOT VERIFIED                      | Unit scheduling tests pass; database concurrency/public booking proof not complete.                                                                                      |
| 9. Billing/entitlements          | NOT VERIFIED                      | No live webhook/entitlement verification.                                                                                                                                |
| 10. Audit/logging                | PARTIAL                           | Trigger catalog verified; end-to-end actor/log integrity not proven.                                                                                                     |
| 11. Storage                      | NOT VERIFIED                      | Cross-tenant object tests not run.                                                                                                                                       |
| 12. Notifications/jobs           | NOT VERIFIED                      | Vector/local analytics unhealthy; job/provider flow not fully verified.                                                                                                  |
| 13. Auth/session                 | NOT VERIFIED                      | No complete session lifecycle matrix.                                                                                                                                    |
| 14. Abuse/rate limiting          | NOT VERIFIED                      | No distributed/public endpoint verification.                                                                                                                             |
| 15. Frontend/E2E                 | NOT VERIFIED                      | Existing builds/unit tests pass; critical E2E flows not proven.                                                                                                          |
| 16. Dependencies/config/secrets  | BLOCKED                           | Four production dependency advisories remain; secrets/config environment not fully verified.                                                                             |
| 17. Backup/recovery              | NOT VERIFIED                      | No disposable restore test completed.                                                                                                                                    |
| 18. Staging verification         | BLOCKED                           | Linked environment is UNKNOWN and untouched.                                                                                                                             |
| 19. Production readiness         | BLOCKED                           | Multiple critical gates remain unverified.                                                                                                                               |

**Production decision: BLOCKED.** The local migration foundation is now proven through `00024`; this is not production approval.

#### Worktree artifacts

- Gate 2 migration edits are limited to `supabase/migrations/00007_medical_domain.sql`, `supabase/migrations/00008_scheduling_engine.sql`, and `supabase/migrations/00020_p0_rls_fixes.sql`.
- Supabase CLI created the untracked local metadata file `supabase/.branches/_current_branch` containing `main`; it has been left in place.

### Gate 2 Follow-up: Network and Remaining Catalog Findings (2026-09-30)

#### Network safety gate

- Reconfirmed after `npx supabase stop`: `docker ps -a` is empty and no listeners remain on ports `54321`, `54322`, `54323`, `54324`, or `54327`.
- Docker Desktop is running, but Ubuntu WSL cannot resolve the Docker CLI; Windows is the only working Docker client in this environment.
- Windows Firewall profiles are disabled, the current process is not elevated, and the loopback bridge-option probe still published to `0.0.0.0` and `::`. The probe container and network were removed.
- Supabase must remain stopped. A second bootstrap was **NOT RUN** because safe local port binding is not established. External reachability was not tested; the observed wildcard publication represented a potential exposure while the stack was running, not proof that another host connected.
- Administrator action required before any further Supabase start: enable Windows Defender Firewall for the active host profiles with inbound default-deny and ensure no inbound allow rule exposes Supabase ports, or configure an approved Docker Desktop/Engine setting that demonstrably binds all Supabase host ports only to loopback. Then verify the listeners again before continuing. No firewall, WSL, or Docker-wide configuration was changed in this session.

#### RLS-disabled table review (migration-source evidence)

- `00014_rls_policies.sql` says it enables RLS on all business tables, but its enable list omits `appointment_reschedule_history`, `appointment_status_history`, `doctor_services`, and `service_categories`.
- Searches across migrations `00001`–`00022` found no later `ENABLE ROW LEVEL SECURITY` or table policies for those four tables. No migration comment or policy rationale indicates that leaving them without RLS is intentional.
- Security impact: without RLS, the database does not apply tenant/row predicates to these tables. If `anon` or `authenticated` have table privileges through Supabase default grants, PostgREST access is not tenant-filtered by RLS. Actual effective table ACLs were not captured in the first bootstrap catalog queries, so API-role reachability is **NOT VERIFIED**.
- Table-specific risk: `service_categories` carries `clinic_id`; `doctor_services` links doctors to services and can reveal or mutate cross-clinic assignments; appointment status/reschedule history can expose patient scheduling/status metadata and actor/reason fields through their parent appointment. No policy redesign was made because the local DB is stopped and network safety has not been established.
- Classification: **UNINTENTIONAL MIGRATION COVERAGE GAP — impact depends on effective grants; grant reachability NOT VERIFIED.** Preserve as a follow-up security finding; do not mark these boundaries safe.

#### Vector service

- During the first local start, `supabase_vector_cos` was in `Restarting (0)` while database, Auth, API gateway, Studio, and other checked core services reported healthy.
- `supabase/config.toml` has `[analytics].enabled = true`; Supabase CLI configuration documents this as the local analytics/Logflare service. The migration chain does not reference Vector or its tables/extensions.
- Classification: Vector is **NOT REQUIRED for applying migrations or inspecting PostgreSQL schema**, but local analytics/log ingestion was unhealthy/unverified. Its cause was not investigated because the stack had to be stopped for port safety.

#### Supabase CLI branch metadata

- `supabase/.branches/_current_branch` contains only `main`, was created during local Supabase CLI startup, and is local CLI branch-tracking metadata rather than a migration or application source file.
- It is currently untracked and `.gitignore` does not ignore `supabase/.branches`. It has not been deleted or added to `.gitignore` in this gate; handle ignore policy separately if desired.

#### Final Gate 2 state

**Gate 2: BLOCKED.** Proven: the first fresh local bootstrap applies `00001`–`00022`, including `00021` and `00022`, after the documented `00007`/`00020` repairs. Not proven: safe host networking for a restart, second fresh bootstrap, effective table grants for the four RLS-disabled tables, full trigger/FK/index/EXECUTE-grant catalog inventory, and Vector health. The linked/remote Supabase project was not contacted. Production status remains **BLOCKED**.

### Independent Verification Update (2026-10-05)

#### Fresh application checks

- `npm run typecheck`: **PASS**, 7/7 workspaces.
- `npm run lint`: **PASS WITH WARNINGS**, 0 errors and 11 warnings.
- `npm run test`: **PASS**, 32 web test files / 415 tests and 1 admin test file / 7 tests. The waitlist test file passed in this full run. An earlier isolated waitlist invocation failed during Vite alias resolution; the full-run pass supersedes the claim that the waitlist behavior currently has no passing suite, but does not explain that isolated-run discrepancy.
- `npm run build`: **PASS**, all 3 Next.js applications completed; Turbo reported 3 successful build tasks in 9m34s. The earlier timeout observation was incomplete; the eventual terminal completion is the authoritative result.
- `npm audit --omit=dev --workspace=@cos/web --audit-level=moderate`: **FAIL**, 4 vulnerabilities (2 moderate, 2 high): `nanoid` (<3.3.18), `next-intl` (<=4.9.1), and `next`'s nested `postcss` (<=8.5.22). npm's suggested complete fixes include breaking upgrades. No dependency changes were applied.

#### Migration/runtime gate

- Current command: `npx supabase db reset`. **BLOCKED**, exit code 1: Docker and Podman are not available (`docker: command not found`). This invocation did not execute migrations.
- Current source contains migrations `00001` through `00031`. Prior recorded local PostgreSQL evidence only reaches `00024`; migrations `00025`–`00031` have no bootstrap/catalog evidence in this session.
- No linked or remote database was contacted. Effective ACLs, catalog state, and live PostgREST behavior for current migrations remain **NOT VERIFIED**.
- Historical migrations `00007`, `00008`, and `00020` are modified in the current worktree, while linked-project migration history remains unknown. Whether those versions have already been applied remotely is **UNKNOWN**; do not push or deploy these migration changes until that is reconciled.

#### Source-confirmed security risks (runtime exploitability not tested)

- **Appointment history actor/data forgery:** `00023` allows authenticated INSERT to `appointment_status_history` and `appointment_reschedule_history` when the referenced appointment is in the active clinic and the caller has an allowed clinic role; `00026` grants those INSERT privileges. The checks do not bind `changed_by` to the caller's internal user ID or validate the claimed status transition/timestamps. A direct authenticated PostgREST insert can therefore attempt to forge audit/history content. The live ACL/policy result is not rechecked because the current local DB is unavailable.
- **Concurrent impersonation starts:** `00031` checks for an active session and then inserts a new one, but does not lock/serialize the admin row and the migration chain has no partial unique index enforcing one unended session per admin. Concurrent calls can pass the check before either insert commits. The RPC's writes are transaction-atomic, but its one-active-session invariant is not concurrency-safe by source inspection. No DB concurrency test is present under `apps/**/__tests__/**`.

#### Audit-document accuracy

- Several deployment/readiness documents are stale relative to the current project configuration. `docs/DEPLOYMENT_ARCHITECTURE_DECISION.md`, `docs/DEPLOYMENT_GUIDE.md`, `docs/FINAL_PRE_DEPLOYMENT_INVENTORY.md`, and `docs/FINAL_PRODUCTION_READINESS_REPORT.md` still prescribe Hostinger/standalone deployment and/or 20 migrations, while the current `AGENTS.md` and Cloudflare deployment docs identify Cloudflare Workers and the migration directory now ends at `00031`.
- Historical readiness assertions in those files are not fresh verification evidence. They must not override the blocked gates or the unresolved findings above.

#### Current decision

**Production status: BLOCKED.** Application typecheck, lint, unit tests, and production builds pass (lint has warnings), but the current migration stack has not been reset from zero in this environment; live RLS/role/tenant/PostgREST attacks, DB concurrency, complete API/schema contracts, E2E role journeys, staging, production configuration, and backup/restore remain unproven. Passing tests do not satisfy the production gate.

### Final Remediation Pass (2026-10-05)

#### State preservation and migration history

- Starting branch: `main`; starting HEAD: `8474d09203eeea0d2ce89a019cd54ac840491d6a`.
- Existing modified and untracked files were preserved. No commit/checkpoint commit, reset, checkout, stash, remote query, migration push, or deployment was performed.
- Source migrations now run through `00033`. Earlier recorded disposable-DB catalog evidence reaches only `00024`; migrations `00025`–`00033` are **SOURCE ONLY / NOT VERIFIED IN POSTGRESQL**.
- Docker, Podman, `psql`, and `postgres` are not available in this execution environment. No `supabase db reset` or `supabase test db` was run. The linked project's environment and applied migration history remain **UNKNOWN — DO NOT MODIFY**.
- Modified historical migrations `00007`, `00008`, and `00020` remain untouched by this pass. Their remote application state is unknown; they must not be pushed until history is reconciled.

#### Forward database fixes authored, not yet DB-proven

- Added `00032_secure_appointment_history.sql`. Appointment status/schedule history is now generated by database triggers within the appointment mutation transaction. Staff actors resolve to internal `public.users.id`; patient actors use `patients.id`; raw Auth UUIDs are not exposed in history rows. Direct client history INSERT/UPDATE/DELETE privileges and append policies are removed. The trigger validates same-clinic references, allowed status transitions, actor role, patient cancellation/reschedule limits, immutable creation/deletion actors, and server timestamps.
- Removed app-side history inserts from appointment creation, public booking, cancellation, and rescheduling routes. The route-level booking regression now asserts PostgreSQL is the history writer.
- Added `supabase/tests/00032_appointment_history_security.sql` in pgTAP format. It covers direct history forgery, actor attribution, invalid transitions, rescheduling, patient-vs-staff actions, cross-clinic references, and clinic isolation. **Not executed** because no disposable PostgreSQL/Supabase runtime is available.
- Added `00033_one_active_impersonation_per_admin.sql`. It adds an expiry, refuses migration if duplicate active sessions already exist, closes expired sessions, emits expiry audit/platform events, and enforces one open session per admin with a partial unique index. `manage_impersonation` now closes expired sessions before start/end operations.
- Added `supabase/tests/00033_impersonation_uniqueness.sql` plus `supabase/tests/concurrent-impersonation.ps1`. The PowerShell harness calls the actual authenticated RPC concurrently and requires an explicit disposable-local-DB opt-in. It also checks loopback host and cleans up only generated fixtures. Syntax parsing passed; **neither database test was executed**.
- Added fast source-contract tests for migrations 00032 and 00033. These are not substitutes for executing their pgTAP/concurrency tests.

#### Dependency remediation

- Updated production dependencies to Next `15.5.27`, next-intl `4.14.9`, PostCSS `8.5.28`, and Nano ID `3.3.19`; OpenNext's declared Next 15 peer range was checked before upgrade.
- Updated test/tooling dependencies to Vitest `4.1.11`, Vite `6.4.3`, Wrangler `4.147.0`, and matching `eslint-config-next` `15.5.27`; added scoped dependency overrides for PostCSS/Nano ID and compatible transitive patches.
- `npm audit --omit=dev --workspace=@cos/web --audit-level=moderate`: **PASS, 0 vulnerabilities**.
- Full `npm audit`: **FAIL, 5 high findings**, all through the development-only Next ESLint plugin chain to `braces@3.0.3`/micromatch/fast-glob. GitHub advisory `GHSA-vfj7-8cjw-p6xm` states braces versions through 3.0.3 are affected and no patched version is published. Removing the framework lint config would drop the active Next rules; forced npm remediation would downgrade it to Next 14, so neither unsafe workaround was applied. This is a documented high-severity development-tooling exception; because an unresolved high advisory is a production gate, status remains **BLOCKED**.
- Restoring the lockfile-pinned optional package `@swc/core-win32-x64-msvc@1.16.13` locally resolved the intermittent Next config native-binding failures. It was installed with `--no-save --ignore-scripts --package-lock=false`; it did not change manifests or lockfile.

#### Application verification after remediation

- `npm run typecheck`: **PASS**, 7/7 workspaces.
- `npm run test`: **PASS**, 34 web test files / 418 tests and 1 admin test file / 7 tests under Vitest 4.1.11.
- `npm run lint`: **PASS WITH WARNINGS**, 0 errors and 11 web warnings.
- `npx turbo build --concurrency=1`: **PASS**, 3/3 application builds (admin, marketing, web). Sequential execution avoids the native package load race observed in parallel builds.
- Public production dependency audit: **PASS, 0 vulnerabilities**. Full-tree audit remains **FAIL** as above.
- No E2E browser journey, database integration test, Cloudflare deployment/build command, staging smoke test, live webhook, or restore exercise was run.

#### Documentation reconciliation

- Added supersession banners to historical Hostinger/20-migration/GO reports and older P0 snapshots. Their content remains for audit history but is not current release approval.
- The authoritative deployment target remains Cloudflare Workers via OpenNext, with Supabase Cloud providing PostgreSQL/Auth/RLS/storage. Current status and evidence are maintained in this document.

#### Final gate decision

**COS — SECURITY/PRODUCTION STATUS: BLOCKED.** Source-level history/impersonation fixes are implemented and application checks pass, but current migrations `00025`–`00033` have not been applied from zero or inspected in a database. The RLS/RBAC/PostgREST attack matrix, actual RPC concurrency test, full schema/grant catalog, E2E journeys, Cloudflare deployment, staging, production secrets/configuration, and backup/restore remain unverified. The full dependency audit retains 5 high dev-tooling findings with no upstream patch for `braces@3.0.3`. No claim of production readiness is supported.
