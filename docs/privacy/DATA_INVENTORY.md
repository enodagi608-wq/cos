# COS Data Inventory and Processing Map

Date: 2026-10-25  
Source: repository migration/source review and local disposable PostgreSQL catalog through migration `00042`; configured production Supabase state was not accessed

## Applications and processing components

| Component | Purpose | Sensitive-data boundary |
|---|---|---|
| `apps/web` | Clinic dashboard, reception/doctor/patient portal, booking, API routes | Authenticated clinic APIs; also public booking and several server-only service-role paths |
| `apps/admin` | Platform administration and support tools | Authenticated platform staff; must not inherit clinic membership or clinical-data rights |
| `apps/marketing` | Public site and registration | Public-facing; should receive only publishable clinic/service information |
| `packages/shared` | Shared types, constants, validation | No database access expected |
| `packages/communication` | Email, WhatsApp, SMS provider abstractions | Outbound message payloads can contain patient contact details and appointment context |
| `packages/payments` | Payment provider abstractions | Billing identifiers and transaction metadata |
| `packages/ai` | Future AI foundation | No AI processing authorization for clinical data is established |
| Supabase PostgreSQL/Auth/Storage/Edge Functions | Persistence, identity, uploaded objects, jobs, notification processing | Service-role credentials bypass RLS; deployed project configuration must be checked independently |
| Cloudflare Workers | Web application hosting and edge security | Operator-controlled code can access server-readable data passed through the app |

## Database tables in the current migration files

All listed database contents are server-readable to a database owner/service-role credential unless specific ciphertext is stored. The source review found no implemented client-side encryption schema or key lifecycle. Runtime pgTAP/catalog verification covers only the named privacy, patient-scope, Storage, and deletion controls; other table policies and production grants still require review.

| Category | Tables | Classification and notes |
|---|---|---|
| Tenant and identity | `organizations`, `clinics`, `users`, `clinic_users`, `platform_staff`, `roles`, `permissions`, `role_permissions` | Clinic configuration, staff identity, memberships and authorization metadata. User/admin contact details may be personal data. Migration `00037` separates platform staff identities from clinic memberships. |
| Patient and clinical | `patients`, `patient_profiles`, `medical_records`, `attachments`, `patient_tags`, `patient_patient_tags`, `data_deletion_requests` | Highly confidential identifiers, contact details, clinical text, attachment metadata, consent and rights requests. Existing content is not client-encrypted. |
| Scheduling and care operations | `appointments`, `appointment_status_history`, `appointment_reschedule_history`, `appointment_sequences`, `waitlist`, `doctors`, `specialties`, `doctor_working_hours`, `doctor_breaks`, `doctor_holidays`, `doctor_services`, `services`, `service_categories`, `working_hours`, `holidays`, `reviews` | Availability and operational fields are needed by booking and reminders. Appointment rows link patients to providers and reveal care relationships. Reviews may contain free text. |
| Communication and jobs | `notification_templates`, `notifications`, `conversations`, `messages`, `whatsapp_config`, `clinic_communication_settings`, `jobs`, `booking_events`, `booking_idempotency` | Templates/configuration plus patient contact details, message bodies, delivery metadata, request payloads, and queued work. Payload minimization and job expiry are required. |
| Subscription and payments | `subscription_plans`, `subscriptions`, `invoices`, `credit_notes`, `billing_events`, `payment_attempts`, `payment_provider_accounts`, `usage_counters` | Business/payment metadata. Keep provider secrets out of query responses and support logs. |
| Platform operations and audit | `feature_flags`, `announcements`, `support_tickets`, `support_ticket_messages`, `impersonation_sessions`, `system_status`, `platform_events`, `audit_logs`, `data_access_logs`, `analytics_daily` | Tickets/messages and platform event/impersonation fields can contain free text or payloads. Migration `00037` removes platform staff access to raw ticket text, event payloads, and legacy impersonation reasons through table access and provides metadata-only admin RPCs. Other logs remain a separate review item. |
| Privacy control | `support_access_requests`, `support_access_grants`, `support_access_audit_events`, `clinic_deletion_requests`, `clinic_deletion_events`, `privacy_operation_rate_limits` | Migrations `00037` and `00039` add clinic-approved support grant metadata and deletion request tracking. Local disposable database tested; no production deployment. Deletion requests are only recorded for legal/retention review; no deletion worker exists. |

## Storage and derived data

- Upload code references `clinic-logos`, `doctor-photos`, `patient-documents`, and `patient-consents` buckets (`patient-consents` maps to the private `patient-documents` bucket).
- Migration `00038` creates public image buckets and a private clinical-document bucket. Clinical paths encode clinic/category/patient identity and RLS policies check membership/doctor scope. Local tests cover selected insert, cross-scope denial, and platform-admin download denial cases. Existing objects and configured production buckets remain unverified.
- Private document signed URLs are capped at five minutes. This is a bearer link while valid; revocation behavior and existing object paths require deployed-project verification.
- Derived/copy locations include Postgres audit JSON, job payloads, notification and conversation bodies, Edge Function execution logs, platform events, Cloudflare/application logs, provider message logs, caches, database backups, exports, and client downloads.
- No `channel()` / `.subscribe()` use was found in the app source. Actual Realtime publication membership and Supabase project settings have not been checked.

## Access paths and existing workflows

- Authenticated clinic API routes mostly use `requireAuth()` / `requireClinicAccess()` and user-bound Supabase sessions; they must still validate every resource's clinic.
- `apps/admin` uses `requireAdmin()` and a user-bound server Supabase client. Migration `00037` derives platform authorization from `platform_staff`, separate from clinic membership. Migration `00042` limits patient-data support request/list/case routes and database RPCs to active `support` identities; `super_admin` remains outside that access domain.
- `getServiceClient()` exists server-side and is used in billing/subscription logic, public booking/auth/search flows, payment/WhatsApp webhooks, patient appointment actions, selected appointment logic, and public metadata. Each call site bypasses RLS and requires its own tenant/resource authorization.
- Supabase Edge Functions `process-job` and `send-notification` create a service-role client. They process queued work and notification payloads; job ownership, tenant binding, and payload/log redaction require adversarial checks.
- `/api/privacy/export` currently provides an owner-only, recently-authenticated, rate-limited JSON or CSV snapshot with a manifest. It caps each table at 1,000 rows and explicitly excludes uploaded bytes, message bodies, logs, and backups; it is not a complete export.
- `/api/privacy/deletion` records a typed-confirmation owner request and append-only status event. There is no clinic deletion worker and no record is marked completed by app code. Backups and third-party purge timing remain unverified.
- `data_deletion_requests` and `/api/public/patient/delete-request` collect patient-originated deletion requests. The route documentation says processing is a staff/operations task; this is not evidence of completed deletion.
- Migration `00037` rejects new `manage_impersonation(start)` requests; the admin route rejects starts. Ending an existing session remains supported.
- Migration `00040` removes `anon` and `authenticated` EXECUTE grants from the `SECURITY DEFINER` public-booking RPC; local checks confirm only `service_role` retains access. Other existing definer functions and service-role call sites need complete independent review.
- Migration `00041` keeps receptionists out of direct patient-table SELECT/INSERT/UPDATE, adds a field-limited audited directory RPC and role-limited registration/update RPCs, and wires core patient and appointment lookup APIs to the projection. Communication, reporting, and background routes remain unverified for receptionist behavior.

## Processing requirements

- Appointment scheduling, availability, patient identity lookup, reminders, billing, and operational reporting currently require server-readable fields.
- Private clinical notes and original clinical document bytes could move to client-side authenticated encryption only after key enrollment, multi-device sharing, recovery, revocation, rotation, and workflow integration are implemented and tested.
- Current app data does **not** meet operator-confidential cryptographic confidentiality. RLS, application roles, HTTPS, encrypted infrastructure disks, or server-held KMS keys do not establish that guarantee.
- Retention, provider backup purge, and Supabase backup schedules are not configured or verified in this source inventory. Do not promise immediate/permanent erasure from backups.
