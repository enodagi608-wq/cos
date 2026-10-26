# ADR: Clinic Privacy, Support Access, Export, and Deletion

Date: 2026-10-25  
Status: Accepted; implementation is partial and not a production security attestation

## Context

COS is a Next.js application backed by Supabase Auth, PostgreSQL/RLS, Storage, and Edge Functions. The working tree contains migrations through `00042`, including uncommitted privacy changes. The app stores and processes patient profiles, medical records, scheduling data, and uploaded clinical files as server-readable data. Migrations `00037`–`00042` and pgTAP tests were applied to a disposable local Supabase PostgreSQL container and catalog-inspected. This does not establish production state.

The existing authorization model uses `clinic_users` for both clinic roles and platform roles. Several historical/current RLS predicates explicitly recognize `super_admin` as a clinic role. The web app also has server-only service-role paths for billing, public flows, webhooks, and some operational routes. This is not a cryptographic boundary against the platform operator.

## Decisions

1. **Keep clinic and platform roles separate.** Platform staff now use `platform_staff`; migration `00037` removes platform-only roles from `clinic_users` and rejects adding them there. Platform administration does not, by itself, satisfy clinic RLS checks.
2. **Use authenticated, database-checked support grants.** Migration `00037` binds one support user to one clinic, one patient ID, one request, exact categories/actions, and an expiry. Migration `00042` restricts grant creation and redemption to active `support` identities; `super_admin` cannot use those RPCs. Approval is clinic-owner-only. The read operation is a narrow patient-case RPC; it returns only approved categories and rechecks identity, patient, clinic, expiry, revocation, and scope. Access is read-only and does not return document bytes. Other support data categories are not yet wired through this grant boundary.
3. **Do not use server-side encryption as an operator-confidentiality claim.** KMS/server-held keys and service credentials are controlled by the application operator. Client-side encryption for clinical notes and files is a separate future stage because the current app has no secure multi-device key distribution, owner recovery, or key-rotation implementation. Until that exists and is integrated end-to-end, all current medical and attachment data remains operator-readable in principle.
4. **Preserve normal server-readable operational fields.** Clinic identity, patient lookup identifiers, appointment state/time, doctor/service references, availability, reminders, billing, and support metadata remain server-readable where the workflows need them. Protect these with least privilege, tenant checks, narrow queries, logging, and retention controls.
5. **Export through a manifest-bearing, user-session endpoint.** `/api/privacy/export` is owner-only, requires a recent Auth session, applies an atomic PostgreSQL rate limit, filters each direct table by the authenticated clinic, and reports exclusions and row caps. It is a sequential, non-transactional partial export; originals, messages, logs, and backups are excluded. It must not be described as complete.
6. **Track deletion requests without pretending data was erased.** `/api/privacy/deletion` records owner-confirmed requests in an append-only event history and marks them pending legal/retention review. There is no clinic-wide deletion worker yet. No destructive job may run until jurisdictional retention rules, dependent tables, processors, backups, and retry/recovery behavior are specified and verified. Patient-rights requests remain distinct from a clinic's authority to delete its records.
7. **No production migration application.** Migrations are additive and must be reviewed and exercised against a suitable test database before any deployment. This task does not authorize production changes.
8. **Keep public booking behind its server authorization boundary.** Catalog review found old explicit grants on `create_public_booking_atomic` despite its historical migration revoking only `PUBLIC`. Migration `00040` removes `anon` and `authenticated` execution and retains `service_role`; PostgreSQL privilege and invocation tests pass locally.
9. **Give reception a narrow patient directory.** Migration `00041` continues to deny receptionist access to the mixed patient base table and direct INSERT/UPDATE. A database-checked RPC returns only id, name, phone, email, status, and creation time, logs each patient access, and supports scoped registration and updates to those directory fields. Patient collection/detail/search and appointment lookup paths use the projection. Other communications, reports, and background paths still need role-specific verification.

## Security guarantees and limits

- **A — Tenant isolation:** selected patient, profile, attachment, and Storage boundaries are tested in a disposable local PostgreSQL database; this is not a full application-wide or production verification.
- **B — Platform-admin restriction:** migration `00037` separates the role domain, and local pgTAP tests verify an unapproved platform staff member has no clinic row access. Other service-role call sites still require independent audit.
- **C — Temporary support access:** request, owner approval/rejection, one-hour read-only grant, immediate revocation, owner history, and one patient-case read RPC are implemented and tested locally. Migration `00042` makes active support identity a database requirement and denies Super Admin from grant creation and redemption. Scope is limited to that RPC; there is no one-time code or bearer token.
- **D — Cryptographic confidentiality:** not provided for existing records or files. An operator controlling the database, server runtime, or service credentials can access server-readable data.
- **E — Export/deletion:** an owner-only partial export and deletion-request intake/status history exist. Export omissions are explicit. Deletion processing is not implemented and no request is marked complete by application code. Existing `data_deletion_requests` remains a separate patient request queue. Backup purge timing is unverified.

## Consequences

The platform operator can still access server-readable data through infrastructure control, privileged database credentials, code deployment, backups, and service-role paths. Application and RLS controls reduce routine access but do not remove that capability. True operator-confidentiality for selected notes/files requires a separately designed and tested client-side encryption system, including staff device enrollment, recovery, revocation, and lost-key behavior. No marketing, sales, or regulatory claim may exceed the guarantees above until evidence changes this record.

The patient base table contains both directory and sensitive fields. Its current RLS policy denies receptionist SELECT. Migration `00041` adds a limited directory RPC and wires patient list/search/detail and appointment list/detail/creation paths to it; the full reception experience, including communications, reports, and background jobs, still needs role-based runtime coverage.

## Required validation before production

- Apply the full migration chain through `00042` to a disposable PostgreSQL/Supabase instance and inspect effective grants, policies, function owners, and `SECURITY DEFINER` execute privileges. Local catalog review also found ten ad-hoc `test_*` `SECURITY DEFINER` functions with default public execution; they are absent from repository migrations and remain an environment anomaly to investigate before production use.
- Run adversarial RLS/API/Storage tests with real authenticated roles; current SQL tests cover support grants and selected patient/Storage scope only.
- Verify actual Storage buckets, policies, Realtime publication membership, logs, backups, and third-party processing in the configured Supabase project.
- Have qualified counsel review retention/deletion requirements for Lebanon and each launch jurisdiction.
- Verify provider backup retention and purge schedules; record the actual values in the privacy overview.
