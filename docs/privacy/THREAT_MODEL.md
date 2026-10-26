# COS Privacy and Access Threat Model

Date: 2026-10-25  
Review type: source review plus disposable local PostgreSQL/Supabase catalog and pgTAP checks; production state not queried

## Assets

- Patient identity/contact details and portal credentials.
- Patient profiles, clinical notes, consent records, attachments, and documents.
- Appointments, booking/cancellation history, availability, doctor/staff identities, and patient communications.
- Clinic configuration, billing, subscriptions, integrations, and support tickets.
- Auth sessions, service-role credentials, support grants, audit history, export archives, and deletion-job state.
- Derived records in notifications, queues, logs, analytics, caches, backups, and external email/WhatsApp providers.

## Trust boundaries

1. **Browser/device:** clinic and support users operate authenticated clients. The device, extensions, injected scripts, browser storage, and delivered application code are outside the database trust boundary.
2. **Web/admin servers:** Next.js route handlers run with user-bound Supabase sessions for ordinary access and use a server-held service-role key for selected workflows. A code/deployment administrator can alter server behavior.
3. **Supabase Auth/PostgreSQL:** JWT identity, RLS, SQL grants, `SECURITY DEFINER` functions, and service-role/BYPASSRLS identities govern database access. SQL files alone do not prove deployed state.
4. **Storage/Realtime:** Storage object policies and publication membership are separate controls from table RLS. No bucket policy definitions or realtime subscriptions were found in the checked-in source; actual project state is unknown.
5. **Background processors and providers:** Edge Functions use the service-role credential. Jobs and outbound notifications may contain patient data and leave the database boundary.
6. **Operations:** logs, telemetry, analytics, database backups, provider backups, support tickets, and administrator tooling may retain identifiers or payloads.

## Actors and capability assumptions

- **Clinic owner/staff:** may be malicious, compromised, or over-privileged; must be limited to active clinic membership and role-specific scope.
- **Patient:** may access only their own portal and submit their own requests; client-supplied clinic/patient IDs are untrusted.
- **Platform administrator/support:** may manage platform operations, but platform role alone must not authorize clinical-data access. A valid approved grant authorizes only its bound clinic/category/action and time window.
- **Application operator/infrastructure administrator:** can deploy code, control service credentials, query backups, or operate Supabase. Existing server-readable clinical data is therefore accessible to this actor in principle.
- **External attacker:** may steal credentials, exploit an API, abuse public booking, guess/replay credentials, exploit XSS, or target storage links.
- **Third-party provider:** may receive message content, identifiers, or attachments that COS sends for delivery/hosting.

## Threats and current controls

| Threat | Existing control found in source | Residual risk / evidence needed |
|---|---|---|
| Clinic A reads or changes Clinic B rows | `requireClinicAccess`, clinic-scoped queries, RLS, doctor/patient links, and Storage path policies | Local pgTAP covers selected patient/profile/attachment and Storage operations. Full app, service-role, and production coverage is incomplete. |
| Platform role reads clinic records without approval | Separate `platform_staff` table, updated platform role predicates, admin identity lookup | Local pgTAP verifies direct table access denied. Every service-role path and deployed platform configuration still needs review. |
| Support request pending, expired, revoked, replayed, cross-clinic, or reused for a second patient | Owner-approved database grant; exact active support identity, clinic, patient ID, categories/actions, and one-hour expiry; per-read binding checks; revocation and append-only audit; no bearer token. `00042` denies `super_admin` identities at grant creation and redemption. | Local pgTAP covers lifecycle, clinic and patient binding, and a misbound Super Admin attempt. One patient-case RPC is wired, with metadata but no document bytes. Additional categories and failed/suspicious endpoint telemetry are incomplete. |
| Receptionist reads clinical fields while performing patient lookup/booking | `00041` keeps base-table SELECT and direct INSERT/UPDATE denied; a clinic/role-checked RPC returns only directory fields and logs each returned patient; core patient and appointment APIs use it | Local pgTAP covers the projection, direct-write denial, restricted creation/update, and role isolation. Communication, reports, background paths, and full browser workflows need verification. |
| Service-role route bypasses RLS | `getServiceClient()` stays server-side | Each call site must independently authenticate and authorize the exact tenant/resource. A service-role key bypasses RLS and is not an authorization check. |
| Uploaded document access via guessed path or stale signed link | `00038` provisions clinic logo/doctor photo buckets and a private clinical-document bucket; scoped object policies require clinic/patient path; private signed links are capped at 5 minutes | Local SQL verifies bucket privacy and scoped insert decisions. Deployed Storage state, download API authorization, existing objects/path migration, and photo endpoint URLs still need review. |
| RLS helper bypass or SQL function escalation | Migrations 00021–00024 set locked search paths, owners, and execute grants for several helpers | Full `SECURITY DEFINER`/grant audit and actual catalog inspection are still required. Later functions include service-role and public-booking paths. |
| Plaintext in logs/jobs/notifications/support messages | Audit helpers and Edge Functions exist | Audit `old_values`/`new_values`, notification payloads, job payloads, free-text tickets, error paths, and provider logs for PHI. No end-to-end log scrubber was established. |
| Realtime leaks | No app subscription call found by static search | Check actual publication, table grants, and project configuration; source search cannot prove deployed Realtime state. |
| Export cross-tenant disclosure | Owner-only user-session API; recent-auth check; atomic DB rate limit; table allowlist and clinic filter; content-disposition download; manifest with exclusions and truncation; audit event | Endpoint tests and real export integration tests are still needed. The export is sequential, capped at 1,000 rows/table, partial, and excludes file bytes, message payloads, logs, and backups. |
| Deletion incomplete or claims exceed backup reality | Owner-only recent-auth request; typed clinic name; reason code; atomic DB rate limit; request/event rows; immutable event trigger | There is no deletion worker, cancellation workflow, legal approval interface, retention schedule, backup purge verification, or processor deletion evidence. Requests remain pending review; no data is deleted. |
| Platform support reads free-text tickets, event logs, or legacy impersonation reasons | Admin routes use metadata-only SQL functions; direct platform reads of support ticket content, platform event payloads, and legacy impersonation records are revoked or denied | Local pgTAP covers selected table access and metadata projections. Database owners and raw database/provider logs remain privileged trust boundaries. |
| XSS/client compromise exposes encrypted data | Current app is not client-side encrypting clinical fields | Browser-side encryption would mitigate database-only access, not malicious delivered code, XSS, extensions, or compromised devices. No D claim is available. |

## Data processing classification

### Server-readable for current COS workflows

Patient identifiers and contact details, appointment times/status, patient-to-doctor/service links, clinician schedules, reminders/communication content, billing, and audit metadata are read by application or background workflows. A platform operator with database/server authority can access these categories in principle. Current RLS and application checks are routine-access controls, not cryptographic barriers.

### Candidates for a future client-side encrypted vault

Private narrative clinical notes and original clinical document bytes are candidates for client-side authenticated encryption before upload. To make that claim, COS must first build and test clinic key creation, authorized staff/device key envelopes, owner recovery, staff removal/rotation, key-version handling, secure import/export, XSS defenses, and lost-recovery-key consequences. This repository has no such completed system. Existing notes/files must not be described as encrypted from the operator.

### Logs, analytics, and derived data

`audit_logs.old_values/new_values`, support ticket bodies, `jobs` payloads, notifications/messages, and service/provider logs can contain free text or identifiers. Minimize/redact these fields and define independent retention. `analytics_daily` is aggregate by design but still clinic-identifiable and commercially sensitive.

## Security invariants for implementation

1. Platform role is not a clinic membership and does not satisfy clinical RLS policies.
2. Every resource operation derives its tenant from authenticated server context or a verified parent row, never an untrusted clinic ID alone.
3. Support access is denied unless the exact grant is active, unexpired, unrevoked, and matches the authenticated support identity, clinic, category, and action. Scope cannot be widened after approval.
4. Support access is read-only by default. Until write-action handling and tests exist, reject write grants.
5. Access audit records contain identifiers, category, action, grant/request IDs, and timestamps, never record contents, tokens, keys, or passwords. Audit mutation/deletion is denied to application roles.
6. Exports are limited to the authorized clinic, list included/excluded categories, exclude credentials/secrets, and expire quickly.
7. Deletion request intake does not report data deletion. Any future worker must be idempotent and must not report completion while supported stores, jobs, or retention steps remain pending.
8. No operator-confidentiality claim is made for any server-readable record or object.

## Incident response

For suspected unauthorized support/clinical access: revoke the grant and support session, disable the implicated platform account, invalidate relevant application sessions and integrations, preserve append-only audit and provider evidence, assess exports/download links and queued jobs, notify the clinic under the incident process, and document any backup/provider retention that prevents immediate purge. Key rotation only helps a client-encrypted category and must not destroy the only usable recovery path.

## Open verification items

- Migrations `00037`–`00042` and the 30 support-access, 16 clinical-scope/Storage, 14 deletion-lifecycle, 5 booking-RPC privilege, 18 receptionist-directory, and 3 support-role-boundary pgTAP assertions passed on a disposable Supabase PostgreSQL container. Existing migration tests `00032` and `00033` also passed (16 assertions).
- Local catalog review exposed legacy explicit `anon`/`authenticated` grants on the public-booking `SECURITY DEFINER` function; additive migration `00040` removes them. Ten ad-hoc public `test_*` SECURITY DEFINER functions are present only in the local audit database and are absent from repository migration source; establish their origin and confirm they are absent from production.
- Review all application `SECURITY DEFINER` functions, RLS policies, service-role call sites, Storage policies, buckets, and Realtime publication against the complete deployed chain; this task reviewed the changed role/support/storage/directory boundaries and identified one legacy RPC grant issue but did not finish a full application-wide audit.
- Verify production Supabase project state only through an approved read-only audit; no production migration has been applied by this task.
- Confirm service-role call-site authorization and service-secret isolation.
- Confirm Supabase, Cloudflare, email, WhatsApp, observability, and backup retention/purge contracts.
- Obtain qualified local legal review for Lebanon and intended launch jurisdictions before setting deletion/retention schedules or making compliance statements.
