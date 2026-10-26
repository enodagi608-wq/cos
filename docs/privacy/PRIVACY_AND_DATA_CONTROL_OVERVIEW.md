# COS Privacy and Data Controls Overview

**Status:** Implementation in progress. This overview describes repository code and tests as of 2026-10-25; it is not a legal-compliance claim or a production deployment attestation.

## What the controls currently do

- Platform staff identities are held separately from clinic memberships. A platform-admin role alone does not satisfy the clinic-role checks for the selected patient, clinical-profile, attachment, and Storage policies.
- A clinic owner can review and approve or reject a support request bound to a support identity, clinic, one patient ID, ticket/reason, requested categories, read-only action, and short expiry. The current grant is limited to that one patient case. It does not expose original file bytes. The owner can revoke it and see the recorded history.
- Clinic owners can request JSON or CSV exports after recent authentication. Each export has a manifest with the included table counts, truncation/error status, and exclusions. The current endpoint is a sequential snapshot, limited to 1,000 rows per table; it is not a complete archive.
- Clinic owners can submit a deletion request after recent authentication and typed clinic-name confirmation. The request enters legal/retention review and an event history is recorded. No clinic data is deleted by this workflow today.
- Platform support tools expose ticket, event, and legacy impersonation metadata without clinic-submitted ticket text, log payloads, or free-text impersonation reasons.
- Selected tenant and clinician scope controls were tested with PostgreSQL RLS in a disposable local Supabase container. These results do not prove the production database has the same migration state or configuration.

## Data confidentiality and clinic control

Patient identifiers, profiles, clinical notes, appointments, and stored documents are currently server-readable. PostgreSQL RLS, route authorization, role separation, HTTPS, storage privacy, and short-lived links restrict routine access; they do not make the platform operator cryptographically unable to read data. COS has not implemented client-side encryption, clinic key recovery, or key rotation. Do not send recovery keys to support; COS does not currently issue such keys.

The clinic is responsible for deciding which staff may use COS and for obtaining appropriate patient authorization. A clinic's administrative authority does not automatically override patient rights or applicable retention duties. A support approval is a temporary access authorization, not an encryption key or identity proof for another person.

## Export contents and exclusions

The current export includes configured clinic profile fields, clinic memberships, providers and services, schedules represented by supported tables, patients, profiles, medical records, attachments metadata, appointments and selected histories, subscription/invoice metadata, and privacy request history where the authenticated owner's RLS permits access.

The manifest reports table-level query errors and whether the row cap was reached. The endpoint excludes original file bytes and paths, message bodies and notification payloads, audit/application/operational logs, provider credentials, authentication secrets, database backups, and third-party processor copies. Queries run sequentially and are not a transactionally consistent snapshot. Clinics needing an authoritative complete archive must request one through a separately verified process until the export is expanded and tested.

## Deletion, retention, and incident response

Deletion requests are not deletion completion. A legally reviewed deletion processor, per-category retention policy, dependent-record cleanup plan, queue/cache/search handling, external processor instructions, retry recovery, and backup purge schedule remain unimplemented or unverified. No instant or permanent backup-erasure promise is made. An owner can inspect the request status and immutable event history; the actual retention schedule must be provided after provider and jurisdiction verification.

For suspected unauthorized support access, the clinic should revoke the active grant immediately and contact COS through the established incident channel. COS operations should suspend the involved support identity, invalidate relevant sessions, preserve access and provider evidence, and review downloads, queued work, and external processors. The current event trail records application-level reads but cannot observe content decrypted entirely on an end-user device; client-side decryption is not currently implemented.

## Legal and external verification

No legal compliance, regulatory approval, or production security certification is claimed. Qualified counsel must review health-record retention, patient rights, data-controller/processor roles, and deletion obligations for Lebanon and each launch jurisdiction. Production verification must inspect the active Supabase project, Cloudflare settings, storage contents, Realtime publication, secrets, logs, backups, and all external processors.
