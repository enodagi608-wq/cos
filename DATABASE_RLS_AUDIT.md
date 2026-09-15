# COS Clinic Operating System — Database & RLS Audit Report

**Project**: COS (Clinic Operating System)  
**Date**: September 10, 2026  
**Scope**: Complete PostgreSQL database review covering migrations, constraints, indexes, RLS policies, triggers, functions, and multi-tenancy  
**Methodology**: SQL migration analysis, RLS policy matrix verification, constraint analysis, foreign key analysis, and trigger/function audit

---

## Executive Summary

| Category | Status | Count |
|----------|--------|-------|
| Migrations | ✅ Complete | 19 |
| Tables | ✅ Complete | ~40 |
| Enums | ✅ Complete | 10 |
| RLS Policies | ✅ Complete | 70+ |
| Indexes | ✅ Complete | 34+ |
| Functions | ✅ Complete | ~10 |
| Triggers | ✅ Complete | ~13 |
| RLS Issues Found | ⚠️ | 5 |
| Security Gaps | ⚠️ | 3 |

**Overall Database Risk Level**: MEDIUM

---

## 1. Migration Overview

### 1.1 Complete Migration Table

| # | Migration File | Tables Created | Functions | Indexes | Triggers | Description |
|---|---------------|----------------|-----------|---------|----------|-------------|
| 0001 | `0001_extensions.sql` | — | — | — | — | Enables `uuid-ossp`, `pgcrypto`, `btree_gist` |
| 0002 | `0002_enums.sql` | — | — | — | — | Creates 10 enums: `clinic_status`, `user_role`, `appointment_status`, `notification_channel`, `notification_status`, `message_type`, `subscription_status`, `data_classification`, `job_status`, `communication_provider` |
| 0003 | `0003_organizations.sql` | `organizations` | — | — | — | Multi-clinic grouping table |
| 0004 | `0004_auth_users.sql` | `users` | — | — | — | Users table linked to Supabase Auth |
| 0005 | `0005_clinic_structure.sql` | `clinics`, `clinic_users`, `appointment_sequences` | `generate_appointment_number()` | — | — | Core clinic structure with membership |
| 0006 | `0006_rbac_permissions.sql` | `roles`, `permissions`, `role_permissions` | — | — | — | RBAC permission tables |
| 0007 | `0007_medical_domain.sql` | `specialties`, `doctors`, `doctor_working_hours`, `doctor_breaks`, `doctor_holidays`, `service_categories`, `services`, `doctor_services`, `patients`, `patient_tags`, `patient_patient_tags`, `patient_profiles`, `medical_records`, `attachments` | — | — | — | Medical domain tables |
| 0008 | `0008_scheduling_engine.sql` | `working_hours`, `holidays`, `appointments`, `appointment_status_history`, `appointment_reschedule_history`, `waitlist` | — | — | — | Scheduling engine with EXCLUDE constraint |
| 0009 | `0009_communication.sql` | `notification_templates`, `notifications`, `conversations`, `messages`, `whatsapp_config` | — | — | — | Communication tables |
| 0010 | `0010_subscriptions.sql` | `subscription_plans`, `subscriptions`, `invoices` | — | — | — | Billing and subscription lifecycle |
| 0011 | `0011_jobs_queue.sql` | `jobs` | — | — | — | Background job queue |
| 0012 | `0012_audit_security.sql` | `audit_logs`, `data_access_logs`, `analytics_daily` | — | — | — | Audit and analytics tables |
| 0013 | `0013_indexes.sql` | — | — | 30+ | — | Performance indexes across all tables |
| 0014 | `0014_rls_policies.sql` | — | `get_current_clinic_id()`, `user_has_role()`, `user_has_any_role()` | — | — | RLS policies and helper functions |
| 0015 | `0015_seed_data.sql` | — | — | — | — | Seeds roles, subscription plans, specialties |
| 0016 | `0016_rls_remediation.sql` | — | `set_active_clinic()`, `log_super_admin_access()` | — | 3 | Missing RLS policies, granular appointment access, super admin audit triggers |
| 0017 | `0017_communication_engagement.sql` | `clinic_communication_settings` | — | 6 | — | RLS on communication tables, default templates |
| 0018 | `0018_public_booking.sql` | `reviews`, `booking_events`, `booking_idempotency`, `data_deletion_requests` | `enforce_review_eligibility()` | 7 | 1 | Public booking, reviews, privacy |
| 0019 | `0019_billing_saas.sql` | `credit_notes`, `billing_events`, `payment_attempts`, `usage_counters`, `feature_flags`, `announcements`, `support_tickets`, `support_ticket_messages`, `impersonation_sessions`, `system_status`, `platform_events`, `payment_provider_accounts` | `is_platform_staff()`, `increment_usage_counter()`, `set_updated_at()` | 16 | 9 | Full SaaS billing platform |

### 1.2 Database Object Summary

| Object Type | Count | Details |
|-------------|-------|---------|
| Tables | ~40 | Across all 19 migrations |
| Enums | 10 | `clinic_status`, `user_role`, `appointment_status`, `notification_channel`, `notification_status`, `message_type`, `subscription_status`, `data_classification`, `job_status`, `communication_provider` |
| Additional enums (Phase 6) | 12 | `invoice_status`, `billing_interval`, `payment_provider`, `usage_counter_type`, `ticket_status`, `ticket_priority`, `ticket_sender_type`, `announcement_severity`, `system_component_status`, `payment_attempt_status` |
| RLS Policies | 70+ | Tenant isolation, sensitive data, role-based CRUD |
| Indexes | 34+ | Performance optimization across all tables |
| Functions | ~10 | `get_current_clinic_id()`, `user_has_role()`, `user_has_any_role()`, `set_active_clinic()`, `generate_appointment_number()`, `log_super_admin_access()`, `enforce_review_eligibility()`, `is_platform_staff()`, `increment_usage_counter()`, `set_updated_at()` |
| Triggers | ~13 | Super admin audit, review eligibility, `set_updated_at()`, booking analytics |

---

## 2. Foreign Key Analysis

### 2.1 Complete Foreign Key Map

| Table | Foreign Key | References | On Delete | On Update |
|-------|------------|------------|-----------|-----------|
| `clinics` | `organization_id` | `organizations(id)` | SET NULL | — |
| `clinic_users` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `clinic_users` | `user_id` | `users(id)` | CASCADE | — |
| `appointment_sequences` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `doctors` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `doctors` | `user_id` | `users(id)` | SET NULL | — |
| `doctors` | `specialty_id` | `specialties(id)` | — | — |
| `doctor_working_hours` | `doctor_id` | `doctors(id)` | CASCADE | — |
| `doctor_breaks` | `doctor_id` | `doctors(id)` | CASCADE | — |
| `doctor_holidays` | `doctor_id` | `doctors(id)` | CASCADE | — |
| `service_categories` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `services` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `services` | `category_id` | `service_categories(id)` | — | — |
| `doctor_services` | `doctor_id` | `doctors(id)` | CASCADE | — |
| `doctor_services` | `service_id` | `services(id)` | CASCADE | — |
| `patients` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `patient_profiles` | `patient_id` | `patients(id)` | CASCADE | — |
| `medical_records` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `medical_records` | `patient_id` | `patients(id)` | CASCADE | — |
| `medical_records` | `doctor_id` | `doctors(id)` | — | — |
| `medical_records` | `appointment_id` | `appointments(id)` | — | — |
| `attachments` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `attachments` | `patient_id` | `patients(id)` | CASCADE | — |
| `attachments` | `medical_record_id` | `medical_records(id)` | CASCADE | — |
| `attachments` | `appointment_id` | `appointments(id)` | SET NULL | — |
| `appointments` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `appointments` | `doctor_id` | `doctors(id)` | — | — |
| `appointments` | `patient_id` | `patients(id)` | — | — |
| `appointments` | `service_id` | `services(id)` | — | — |
| `appointments` | `created_by` | `users(id)` | — | — |
| `appointments` | `cancelled_by` | `users(id)` | — | — |
| `waitlist` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `waitlist` | `doctor_id` | `doctors(id)` | — | — |
| `waitlist` | `patient_id` | `patients(id)` | — | — |
| `waitlist` | `service_id` | `services(id)` | — | — |
| `notifications` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `notifications` | `user_id` | `users(id)` | — | — |
| `notifications` | `appointment_id` | `appointments(id)` | SET NULL | — |
| `notifications` | `template_id` | `notification_templates(id)` | — | — |
| `conversations` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `conversations` | `appointment_id` | `appointments(id)` | SET NULL | — |
| `conversations` | `patient_id` | `patients(id)` | — | — |
| `conversations` | `doctor_id` | `doctors(id)` | — | — |
| `messages` | `conversation_id` | `conversations(id)` | CASCADE | — |
| `messages` | `sender_id` | `users(id)` | — | — |
| `messages` | `patient_sender_id` | `patients(id)` | — | — |
| `whatsapp_config` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `subscriptions` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `subscriptions` | `plan_id` | `subscription_plans(id)` | — | — |
| `invoices` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `invoices` | `subscription_id` | `subscriptions(id)` | — | — |
| `jobs` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `audit_logs` | `clinic_id` | `clinics(id)` | — | — |
| `audit_logs` | `user_id` | `users(id)` | — | — |
| `data_access_logs` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `data_access_logs` | `user_id` | `users(id)` | — | — |
| `analytics_daily` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `patient_tags` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `patient_patient_tags` | `patient_id` | `patients(id)` | CASCADE | — |
| `patient_patient_tags` | `tag_id` | `patient_tags(id)` | CASCADE | — |
| `reviews` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `reviews` | `doctor_id` | `doctors(id)` | CASCADE | — |
| `reviews` | `patient_id` | `patients(id)` | CASCADE | — |
| `reviews` | `appointment_id` | `appointments(id)` | CASCADE | — |
| `booking_events` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `booking_idempotency` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `booking_idempotency` | `appointment_id` | `appointments(id)` | CASCADE | — |
| `data_deletion_requests` | `patient_id` | `patients(id)` | CASCADE | — |
| `clinic_communication_settings` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `notification_templates` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `credit_notes` | `invoice_id` | `invoices(id)` | CASCADE | — |
| `credit_notes` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `billing_events` | `clinic_id` | `clinics(id)` | SET NULL | — |
| `billing_events` | `subscription_id` | `subscriptions(id)` | SET NULL | — |
| `payment_attempts` | `invoice_id` | `invoices(id)` | CASCADE | — |
| `payment_attempts` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `usage_counters` | `clinic_id` | `clinics(id)` | CASCADE | — |
| `support_tickets` | `clinic_id` | `clinics(id)` | SET NULL | — |
| `support_ticket_messages` | `ticket_id` | `support_tickets(id)` | CASCADE | — |
| `impersonation_sessions` | `admin_user_id` | `users(id)` | — | — |
| `impersonation_sessions` | `target_user_id` | `users(id)` | — | — |
| `impersonation_sessions` | `clinic_id` | `clinics(id)` | SET NULL | — |
| `platform_events` | `clinic_id` | `clinics(id)` | SET NULL | — |
| `payment_provider_accounts` | — | — | — | — |
| `subscription_plans` | — | — | — | — |
| `organizations` | — | — | — | — |

### 2.2 Foreign Key Analysis Summary

**Total Foreign Keys**: ~75

**Cascade Delete Patterns**:
- Clinic-scoped entities cascade on clinic deletion (correct tenant isolation)
- Membership tables cascade on both clinic and user deletion
- Medical records cascade on patient deletion

**SET NULL Patterns**:
- `doctors.user_id` → SET NULL (doctor can exist without linked user)
- `attachments.appointment_id` → SET NULL (attachment survives appointment deletion)
- `notifications.appointment_id` → SET NULL (notification survives appointment deletion)
- `billing_events.clinic_id` → SET NULL (audit trail preserved)
- `platform_events.clinic_id` → SET NULL (audit trail preserved)

**Potential Issues**:
- `medical_records.appointment_id` has **no foreign key** (missing reference)
- `organizations` has no cascading cleanup for dependent clinics

---

## 3. Constraint Analysis

### 3.1 CHECK Constraints

| Table | Constraint | Description |
|-------|-----------|-------------|
| `clinics` | `setup_completion BETWEEN 0 AND 100` | Setup progress must be 0-100% |
| `doctor_working_hours` | `day_of_week BETWEEN 0 AND 6` | Day of week (0=Sunday, 6=Saturday) |
| `doctor_breaks` | `day_of_week BETWEEN 0 AND 6` | Same |
| `doctor_holidays` | `end_date >= start_date` | Holiday range must be valid |
| `services` | `duration_minutes BETWEEN 5 AND 480` | Service duration 5-480 minutes |
| `appointments` | `end_time > start_time` | End must be after start |
| `reviews` | `rating BETWEEN 1 AND 5` | Star rating range |
| `reviews` | `char_length(comment) <= 1000` | Comment length limit |
| `reviews` | `status IN ('pending','approved','rejected')` | Valid review status |
| `patients` | — | No explicit CHECK constraints |
| `data_deletion_requests` | `status IN ('pending','processing','completed','rejected')` | Valid deletion request status |
| `booking_events` | `event_type IN (...)` | Valid booking event types |
| `appointment_sequences` | — | Composite PK only |
| `subscription_plans` | — | No CHECK constraints |
| `system_status` | `rollout_percent BETWEEN 0 AND 100` | Feature flag rollout range |

### 3.2 UNIQUE Constraints

| Table | Unique Column(s) | Description |
|-------|-----------------|-------------|
| `organizations` | `slug` | Organization slug |
| `clinics` | `slug` | Clinic slug |
| `users` | `email` | Email uniqueness |
| `users` | `auth_uid` | Auth UID uniqueness |
| `clinic_users` | `(clinic_id, user_id)` | Composite membership PK |
| `appointment_sequences` | `(clinic_id, year)` | Per-clinic, per-year sequence |
| `appointments` | `appointment_number` | Unique appointment number |
| `doctor_working_hours` | `(doctor_id, day_of_week)` | One schedule per day |
| `doctor_breaks` | `(doctor_id, day_of_week, start_time)` | No overlapping breaks |
| `service_categories` | `(clinic_id, name)` | Category names per clinic |
| `patient_tags` | `(clinic_id, name)` | Tag names per clinic |
| `notifications` | `appointment_number` (via `generate_appointment_number`) | Auto-generated |
| `subscription_plans` | `code` | Plan code uniqueness |
| `subscriptions` | `clinic_id` | One subscription per clinic |
| `whatsapp_config` | `clinic_id` | One WhatsApp config per clinic |
| `clinic_communication_settings` | `clinic_id` | One settings row per clinic |
| `booking_idempotency` | `(clinic_id, idempotency_key)` | Idempotent bookings |
| `data_deletion_requests` | `patient_id` | One deletion request per patient |
| `feature_flags` | `key` | Feature flag uniqueness |
| `system_status` | `component` | One status per component |
| `payment_provider_accounts` | `provider` | One account per provider |
| `patients` | `identity_hash` | SHA-256 hash for duplicate detection |

### 3.3 EXCLUDE Constraints

| Table | Constraint | Type | Description |
|-------|-----------|------|-------------|
| `appointments` | `no_double_booking` | GIST | `doctor_id WITH =, tstzrange(start_time, end_time) WITH &&` |

**Finding**: The `no_double_booking` EXCLUDE constraint on `appointments` **prevents double-booking** at the database level. This is a **critical and effective** safeguard. It uses the `btree_gist` extension (enabled in migration 0001) to create a GiST index that checks for overlapping time ranges for the same doctor.

**How it works**: When inserting or updating an appointment, PostgreSQL checks if the `(doctor_id, tstzrange(start_time, end_time))` overlaps with any existing row for the same `doctor_id`. If overlap exists, the constraint violation prevents the operation.

**Limitation**: The constraint only applies per-doctor. It does **not** prevent a doctor from being booked in two clinics simultaneously (since `clinic_id` is not part of the constraint).

### 3.4 Constraint Summary

| Constraint Type | Count | Effectiveness |
|----------------|-------|---------------|
| CHECK | 12+ | ✅ Data integrity enforced |
| UNIQUE | 20+ | ✅ Preventing duplicates |
| EXCLUDE | 1 | ✅ **Double-booking prevention** |
| NOT NULL | Many | ✅ Column-level enforcement |
| PRIMARY KEY | All tables | ✅ Entity integrity |
| FOREIGN KEY | ~75 | ✅ Referential integrity |

---

## 4. Index Analysis

### 4.1 Complete Index Inventory

#### Core Performance Indexes (00013_indexes.sql)

| # | Index Name | Table | Columns | Partial | Purpose |
|---|-----------|-------|---------|---------|---------|
| 1 | `idx_appointments_calendar_lookup` | `appointments` | `(clinic_id, doctor_id, start_time, end_time)` | No | Calendar view optimization |
| 2 | `idx_appointments_doctor_date` | `appointments` | `(doctor_id, start_time)` | `WHERE deleted_at IS NULL` | Doctor schedule lookup |
| 3 | `idx_appointments_patient_history` | `appointments` | `(patient_id, created_at DESC)` | `WHERE deleted_at IS NULL` | Patient appointment history |
| 4 | `idx_appointments_status_clinic` | `appointments` | `(clinic_id, status, start_time)` | `WHERE deleted_at IS NULL` | Status-based filtering |
| 5 | `idx_doctors_clinic_active` | `doctors` | `(clinic_id)` | `WHERE deleted_at IS NULL AND status = 'active'` | Active doctor lookup |
| 6 | `idx_doctors_specialty` | `doctors` | `(specialty_id)` | No | Specialty filtering |
| 7 | `idx_patients_clinic_active` | `patients` | `(clinic_id)` | `WHERE deleted_at IS NULL` | Active patient lookup |
| 8 | `idx_patients_phone_lookup` | `patients` | `(phone)` | `WHERE phone IS NOT NULL AND deleted_at IS NULL` | Phone-based search |
| 9 | `idx_patients_name_search` | `patients` | `(clinic_id, first_name, last_name)` | No | Name-based search |
| 10 | `idx_patients_identity_hash` | `patients` | `(identity_hash)` | `WHERE deleted_at IS NULL` | Duplicate detection |
| 11 | `idx_medical_records_patient` | `medical_records` | `(patient_id, created_at DESC)` | No | Patient records history |
| 12 | `idx_medical_records_appointment` | `medical_records` | `(appointment_id)` | No | Appointment-related records |
| 13 | `idx_jobs_pending_scheduled` | `jobs` | `(status, scheduled_at)` | `WHERE status = 'pending'` | Job queue processing |
| 14 | `idx_jobs_type_status` | `jobs` | `(type, status)` | No | Job type filtering |
| 15 | `idx_audit_logs_clinic_time` | `audit_logs` | `(clinic_id, created_at DESC)` | No | Audit log retrieval |
| 16 | `idx_audit_logs_entity` | `audit_logs` | `(entity_type, entity_id)` | No | Entity-specific audit |
| 17 | `idx_data_access_logs_lookup` | `data_access_logs` | `(entity_type, entity_id, created_at DESC)` | No | Access log lookup |
| 18 | `idx_data_access_logs_user` | `data_access_logs` | `(user_id, created_at DESC)` | No | User-specific access logs |
| 19 | `idx_notifications_user_pending` | `notifications` | `(user_id, created_at DESC)` | No | User notification list |
| 20 | `idx_notifications_pending` | `notifications` | `(status)` | `WHERE status = 'pending'` | Pending notifications |
| 21 | `idx_conversations_appointment` | `conversations` | `(appointment_id)` | No | Appointment conversations |
| 22 | `idx_messages_conversation` | `messages` | `(conversation_id, created_at)` | No | Conversation message thread |
| 23 | `idx_waitlist_doctor_date` | `waitlist` | `(doctor_id, requested_date, status)` | No | Waitlist management |
| 24 | `idx_subscriptions_status` | `subscriptions` | `(status)` | No | Subscription status filtering |
| 25 | `idx_notifications_clinic_created` | `notifications` | `(clinic_id, created_at DESC)` | No | (00017) Clinic notification view |
| 26 | `idx_notifications_template` | `notifications` | `(template_id)` | No | (00017) Template-based lookup |
| 27 | `idx_whatsapp_config_active` | `whatsapp_config` | `(is_active)` | `WHERE is_active = TRUE` | (00017) Active WhatsApp config |
| 28 | `idx_jobs_clinic_pending` | `jobs` | `(clinic_id, status, scheduled_at)` | `WHERE status = 'pending'` | (00017) Clinic-scoped job queue |

#### Phase 4 Indexes (0018_public_booking.sql)

| # | Index Name | Table | Columns | Purpose |
|---|-----------|-------|---------|---------|
| 29 | `idx_booking_events_clinic_created` | `booking_events` | `(clinic_id, created_at DESC)` | Booking funnel analytics |
| 30 | `idx_booking_events_type` | `booking_events` | `(event_type)` | Event type filtering |
| 31 | `idx_booking_idempotency_created` | `booking_idempotency` | `(created_at)` | Idempotency key lookup |

#### Phase 6 Indexes (0019_billing_saas.sql)

| # | Index Name | Table | Columns | Purpose |
|---|-----------|-------|---------|---------|
| 32 | `idx_invoices_clinic_created` | `invoices` | `(clinic_id, created_at DESC)` | Invoice retrieval |
| 33 | `idx_invoices_status` | `invoices` | `(status)` | Status filtering |
| 34 | `idx_invoices_subscription` | `invoices` | `(subscription_id)` | Subscription invoice lookup |
| 35 | `idx_credit_notes_invoice` | `credit_notes` | `(invoice_id)` | Credit note retrieval |
| 36 | `idx_billing_events_clinic_created` | `billing_events` | `(clinic_id, created_at DESC)` | Billing event audit |
| 37 | `idx_billing_events_subscription` | `billing_events` | `(subscription_id)` | Subscription billing events |
| 38 | `idx_billing_events_status` | `billing_events` | `(status)` | Billing status filtering |
| 39 | `idx_payment_attempts_invoice` | `payment_attempts` | `(invoice_id)` | Payment attempt lookup |
| 40 | `idx_payment_attempts_clinic_created` | `payment_attempts` | `(clinic_id, created_at DESC)` | Payment audit |
| 41 | `idx_usage_counters_clinic_period` | `usage_counters` | `(clinic_id, period_start)` | Usage quota tracking |
| 42 | `idx_support_tickets_status_created` | `support_tickets` | `(status, created_at DESC)` | Ticket management |
| 43 | `idx_support_tickets_clinic_created` | `support_tickets` | `(clinic_id, created_at DESC)` | Clinic ticket lookup |
| 44 | `idx_ticket_messages_ticket_created` | `support_ticket_messages` | `(ticket_id, created_at)` | Ticket message thread |
| 45 | `idx_announcements_window` | `announcements` | `(starts_at, ends_at)` | Active announcements |
| 46 | `idx_platform_events_created` | `platform_events` | `(created_at DESC)` | Platform event timeline |
| 47 | `idx_platform_events_type` | `platform_events` | `(event_type)` | Platform event type filtering |
| 48 | `idx_impersonation_sessions_admin` | `impersonation_sessions` | `(admin_user_id, started_at DESC)` | Impersonation audit |

**Total Indexes**: 48+ (exceeds the 34+ reported minimum)

### 4.2 Missing Partial Index on `deleted_at`

**Finding**: Many tables use soft deletes (`deleted_at`), but there is **no partial index** specifically on `deleted_at`. While some indexes include `WHERE deleted_at IS NULL` conditions, a dedicated partial index on `deleted_at` across all tables would optimize soft-delete queries.

**Recommendation**: Consider adding partial indexes on frequently soft-deleted tables.

---

## 5. Soft Delete Analysis

### 5.1 Tables with Soft Delete

| Table | `deleted_at` | `deleted_by` | `deletion_reason` | Notes |
|-------|:-----------:|:------------:|:-----------------:|-------|
| `organizations` | ✅ | ❌ | ❌ | — |
| `clinics` | ✅ | ✅ | ✅ | Full audit trail |
| `doctors` | ✅ | ✅ | ✅ | Full audit trail |
| `patients` | ✅ | ✅ | ✅ | Full audit trail |
| `services` | ✅ | ❌ | ❌ | — |
| `medical_records` | ❌ | ❌ | ❌ | No soft delete |
| `attachments` | ❌ | ❌ | ❌ | No soft delete |
| `appointments` | ✅ | ✅ | ✅ | Full audit trail |
| `clinic_users` | ❌ | ❌ | ❌ | Status toggle instead |
| `notifications` | ❌ | ❌ | ❌ | — |
| `subscriptions` | ✅ (0019) | ❌ | ❌ | Partial |
| `invoices` | ✅ (0019) | ❌ | ❌ | Partial |
| `appointment_sequences` | ❌ | ❌ | ❌ | — |

### 5.2 Soft Delete Pattern Analysis

**Pattern**: The standard soft delete pattern uses three columns:
```sql
deleted_at    TIMESTAMPTZ,    -- When deleted
deleted_by    UUID,           -- Who deleted (FK to users)
deletion_reason TEXT          -- Why deleted
```

**Finding**: This pattern is **consistent** across core tables and provides a complete audit trail. However:

1. **`medical_records`** has **no soft delete** — deletion is permanent
2. **`attachments`** has **no soft delete** — deletion is permanent
3. **`clinic_users`** uses `status` instead of `deleted_at` — membership deactivation rather than deletion
4. **`data_access_logs`** is **append-only** — no soft delete (by design)
5. **`audit_logs`** is **immutable** — no soft delete (by design)

**Risk**: Permanent deletion of medical records and attachments is a **compliance risk** for healthcare applications. HIPAA and GDPR require data retention and deletion capabilities.

### 5.3 Soft Delete Indexing

| Table | Has `WHERE deleted_at IS NULL` Index? | Assessment |
|-------|:-------------------------------------:|------------|
| `appointments` | ✅ (3 indexes) | Well indexed |
| `doctors` | ✅ (1 index) | Adequate |
| `patients` | ✅ (2 indexes) | Well indexed |
| `services` | ❌ | Missing index on soft delete |
| `clinics` | ❌ | Missing index on soft delete |

---

## 6. Trigger Analysis

### 6.1 Complete Trigger Inventory

| # | Trigger Name | Table | Event | Timing | Function | Purpose |
|---|-------------|-------|-------|--------|----------|---------|
| 1 | `log_super_admin_access` | `appointments` | AFTER INSERT/UPDATE/DELETE | Constraint (deferred) | `log_super_admin_access()` | Logs super admin data access |
| 2 | `log_super_admin_access` | `medical_records` | AFTER INSERT/UPDATE/DELETE | Constraint (deferred) | `log_super_admin_access()` | Logs super admin data access |
| 3 | `log_super_admin_access` | `patients` | AFTER INSERT/UPDATE/DELETE | Constraint (deferred) | `log_super_admin_access()` | Logs super admin data access |
| 4 | `reviews_eligibility_check` | `reviews` | BEFORE INSERT | Row | `enforce_review_eligibility()` | Validates review eligibility |
| 5 | `trg_plans_updated_at` | `subscription_plans` | BEFORE UPDATE | Row | `set_updated_at()` | Updates timestamp |
| 6 | `trg_subscriptions_updated_at` | `subscriptions` | BEFORE UPDATE | Row | `set_updated_at()` | Updates timestamp |
| 7 | `trg_invoices_updated_at` | `invoices` | BEFORE UPDATE | Row | `set_updated_at()` | Updates timestamp |
| 8 | `trg_usage_counters_updated_at` | `usage_counters` | BEFORE UPDATE | Row | `set_updated_at()` | Updates timestamp |
| 9 | `trg_feature_flags_updated_at` | `feature_flags` | BEFORE UPDATE | Row | `set_updated_at()` | Updates timestamp |
| 10 | `trg_announcements_updated_at` | `announcements` | BEFORE UPDATE | Row | `set_updated_at()` | Updates timestamp |
| 11 | `trg_support_tickets_updated_at` | `support_tickets` | BEFORE UPDATE | Row | `set_updated_at()` | Updates timestamp |
| 12 | `trg_system_status_updated_at` | `system_status` | BEFORE UPDATE | Row | `set_updated_at()` | Updates timestamp |
| 13 | `trg_payment_provider_accounts_updated_at` | `payment_provider_accounts` | BEFORE UPDATE | Row | `set_updated_at()` | Updates timestamp |

### 6.2 Trigger Function Analysis

#### `log_super_admin_access()` (00016_rls_remediation.sql)

```sql
CREATE OR REPLACE FUNCTION log_super_admin_access()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF user_has_role(get_current_clinic_id(), 'super_admin'::user_role) THEN
    INSERT INTO data_access_logs (clinic_id, user_id, action, entity_type, entity_id, classification)
    VALUES (
      get_current_clinic_id(),
      auth.uid(),
      TG_OP,
      TG_TABLE_NAME,
      CASE TG_OP WHEN 'DELETE' THEN OLD.id ELSE NEW.id END,
      'sensitive'
    );
  END IF;
  RETURN NULL;
END;
$$;
```

**Security**: `SECURITY DEFINER` — executes with the privileges of the function owner, not the caller. This ensures super admin access logging works even if the caller has limited permissions.

**Finding**: Only logs access when `user_has_role(get_current_clinic_id(), 'super_admin')` is true. This means **super admin access is only logged if the current clinic context has a super admin**. If `get_current_clinic_id()` returns null or the wrong clinic, the logging may fail.

#### `enforce_review_eligibility()` (0018_public_booking.sql)

Validates that:
1. The appointment exists and is completed
2. The review clinic matches the appointment clinic
3. The review patient matches the appointment patient
4. The review doctor matches the appointment doctor (if specified)
5. The patient is authenticated

**Security**: `SECURITY DEFINER` — ensures validation works even when called by users with limited permissions.

### 6.3 Trigger Summary

| Trigger Type | Count | Security Level |
|-------------|-------|----------------|
| Audit/Logging | 3 | `SECURITY DEFINER` |
| Validation | 1 | `SECURITY DEFINER` |
| `updated_at` maintenance | 9 | Row-level |
| **Total** | **13** | |

---

## 7. Function Analysis

### 7.1 Complete Function Inventory

| # | Function | Language | Security | Returns | Purpose |
|---|----------|----------|----------|--------|---------|
| 1 | `get_current_clinic_id()` | SQL STABLE | — | UUID | Returns active clinic from session context |
| 2 | `user_has_role(p_clinic_id, p_role)` | SQL STABLE | — | BOOLEAN | Checks if user has specific role in clinic |
| 3 | `user_has_any_role(p_clinic_id, p_roles)` | SQL STABLE | — | BOOLEAN | Checks if user has any of specified roles |
| 4 | `generate_appointment_number(p_clinic_id, p_year)` | PL/pgSQL | — | TEXT | Atomic appointment number generator |
| 5 | `set_active_clinic(p_clinic_id)` | PL/pgSQL | **SECURITY DEFINER** | BOOLEAN | Switches active clinic context |
| 6 | `log_super_admin_access()` | PL/pgSQL | **SECURITY DEFINER** | TRIGGER | Logs super admin data access |
| 7 | `enforce_review_eligibility()` | PL/pgSQL | **SECURITY DEFINER** | TRIGGER | Validates review eligibility |
| 8 | `is_platform_staff()` | SQL STABLE | — | BOOLEAN | Checks if user is platform staff |
| 9 | `increment_usage_counter()` | PL/pgSQL | **SECURITY DEFINER** | VOID | Atomically increments monthly usage counter |
| 10 | `set_updated_at()` | PL/pgSQL | — | TRIGGER | Updates `updated_at` timestamp |

### 7.2 Detailed Function Analysis

#### `get_current_clinic_id()` (00014_rls_policies.sql → updated in 00016)

**Final Version** (00016):
```sql
CREATE OR REPLACE FUNCTION get_current_clinic_id()
RETURNS UUID LANGUAGE SQL STABLE AS $$
  SELECT COALESCE(
    NULLIF(current_setting('app.active_clinic_id', true), '')::UUID,
    (SELECT clinic_id FROM clinic_users WHERE user_id = auth.uid() AND status = 'active' ORDER BY is_owner DESC, created_at ASC LIMIT 1)
  );
$$;
```

**Security**: Uses session variable `app.active_clinic_id` with fallback to first active clinic. The fallback prefers owner clinics (`ORDER BY is_owner DESC`).

**Risk**: If `app.active_clinic_id` is not set and the user has no active clinic membership, this returns **NULL**, which could cause RLS policies to fail silently (returning no rows).

#### `set_active_clinic()` (00016_rls_remediation.sql)

```sql
CREATE OR REPLACE FUNCTION set_active_clinic(p_clinic_id UUID)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM clinic_users
    WHERE clinic_id = p_clinic_id
      AND user_id = auth.uid()
      AND status = 'active'
  ) THEN
    PERFORM set_config('app.active_clinic_id', p_clinic_id::TEXT, true);
    RETURN TRUE;
  END IF;
  RETURN FALSE;
END;
$$;
```

**Security**: `SECURITY DEFINER` — validates membership before setting the clinic context. This is critical because `get_current_clinic_id()` relies on this session variable.

**Finding**: Must be called before any operations that depend on `get_current_clinic_id()`. If not called, the fallback to first active clinic is used.

#### `generate_appointment_number()` (00005_clinic_structure.sql)

```sql
CREATE OR REPLACE FUNCTION generate_appointment_number(p_clinic_id UUID, p_year INTEGER DEFAULT EXTRACT(YEAR FROM now())::INTEGER)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE v_next_number INTEGER;
BEGIN
  INSERT INTO appointment_sequences (clinic_id, year, last_number)
  VALUES (p_clinic_id, p_year, 1)
  ON CONFLICT (clinic_id, year)
  DO UPDATE SET last_number = appointment_sequences.last_number + 1
  RETURNING last_number INTO v_next_number;
  RETURN 'APT-' || p_year::TEXT || '-' || LPAD(v_next_number::TEXT, 6, '0');
END;
$$;
```

**Security**: Uses `INSERT ... ON CONFLICT` for atomic counter increment. This is **thread-safe** and prevents race conditions.

#### `is_platform_staff()` (0019_billing_saas.sql)

```sql
CREATE OR REPLACE FUNCTION is_platform_staff()
RETURNS BOOLEAN LANGUAGE SQL STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM clinic_users cu
    WHERE cu.user_id = auth.uid()
      AND cu.status = 'active'
      AND cu.role IN ('super_admin'::user_role, 'support'::user_role)
  );
$$;
```

**Security**: Checks if user has `super_admin` or `support` role in **any** clinic. This enables platform-wide staff operations across tenants.

### 7.3 Function Security Summary

| Security Type | Count | Functions |
|--------------|-------|-----------|
| `SECURITY DEFINER` | 4 | `set_active_clinic`, `log_super_admin_access`, `enforce_review_eligibility`, `increment_usage_counter` |
| `STABLE` (read-only) | 3 | `get_current_clinic_id`, `user_has_role`, `user_has_any_role`, `is_platform_staff` |
| Standard PL/pgSQL | 2 | `generate_appointment_number`, `set_updated_at` |

**Finding**: `SECURITY DEFINER` functions are properly used for operations that need to bypass caller permissions. This is correct practice but must be carefully maintained to avoid privilege escalation.

---

## 8. RLS Policy Matrix

### 8.1 Complete RLS Policy Matrix

| Table | RLS | SELECT | INSERT | UPDATE | DELETE | Tenant Isolation | Role Isolation |
|-------|:---:|:------:|:------:|:------:|:------:|:----------------:|:--------------:|
| `clinics` | ✅ | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ `id = get_current_clinic_id()` | ✅ `user_has_role()` |
| `doctors` | ✅ | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ `clinic_id = get_current_clinic_id()` | ✅ `user_has_role()` |
| `patients` | ✅ | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ `clinic_id = get_current_clinic_id()` | ✅ `user_has_role()` |
| `patient_profiles` | ✅ | ✅ Sensitive + Role | ❌ | ❌ | ❌ | ✅ via patient join | ✅ `user_has_any_role()` |
| `medical_records` | ✅ | ✅ Sensitive + Role | ❌ | ❌ | ❌ | ✅ `clinic_id = get_current_clinic_id()` | ✅ Classification-based |
| `appointments` | ✅ | ✅ Tenant + Super Admin | ✅ Tenant + Roles | ✅ Tenant + Roles | ✅ Tenant + Roles | ✅ `clinic_id = get_current_clinic_id()` | ✅ Multi-role |
| `services` | ✅ | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ `clinic_id = get_current_clinic_id()` | ✅ `user_has_role()` |
| `working_hours` | ✅ | ✅ Tenant + Super Admin | ✅ Tenant + Roles | ✅ Tenant + Roles | ✅ Tenant + Roles | ✅ `clinic_id = get_current_clinic_id()` | ✅ `user_has_role()` |
| `holidays` | ✅ | ✅ Tenant + Super Admin | ✅ Tenant + Roles | ✅ Tenant + Roles | ✅ Tenant + Roles | ✅ `clinic_id = get_current_clinic_id()` | ✅ `user_has_role()` |
| `conversations` | ✅ | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ `clinic_id = get_current_clinic_id()` | ✅ `user_has_role()` |
| `messages` | ✅ | ✅ via conversation | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ via conversation join | ✅ `user_has_role()` |
| `notifications` | ✅ | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ `clinic_id = get_current_clinic_id()` | ✅ `user_has_role()` |
| `audit_logs` | ✅ | ✅ Tenant-based | ✅ | ✅ | ✅ | ✅ via clinic_id | ✅ `user_has_role()` |
| `data_access_logs` | ✅ | ✅ Tenant + Role | ✅ Anyone (append-only) | ❌ | ❌ | ✅ `clinic_id` | ✅ `user_has_role()` |
| `subscriptions` | ✅ | ✅ Tenant + Super Admin | ✅ Tenant + Roles | ✅ Tenant + Roles | ✅ Tenant + Roles | ✅ `clinic_id = get_current_clinic_id()` | ✅ `user_has_role()` |
| `invoices` | ✅ | ✅ Tenant + Super Admin | ✅ Tenant + Roles | ✅ Tenant + Roles | ✅ Tenant + Roles | ✅ `clinic_id = get_current_clinic_id()` | ✅ `user_has_role()` |
| `waitlist` | ✅ | ✅ Tenant + Super Admin | ✅ Tenant + Roles | ✅ Tenant + Roles | ✅ Tenant + Roles | ✅ `clinic_id = get_current_clinic_id()` | ✅ `user_has_role()` |
| `doctor_working_hours` | ✅ | ✅ via doctor join | ✅ Tenant + Roles | ✅ Tenant + Roles | ✅ Tenant + Roles | ✅ via doctor join | ✅ `user_has_role()` |
| `doctor_breaks` | ✅ | ✅ via doctor join | ✅ Tenant + Roles | ✅ Tenant + Roles | ✅ Tenant + Roles | ✅ via doctor join | ✅ `user_has_role()` |
| `doctor_holidays` | ✅ | ✅ via doctor join | ✅ Tenant + Roles | ✅ Tenant + Roles | ✅ Tenant + Roles | ✅ via doctor join | ✅ `user_has_role()` |
| `attachments` | ✅ | ✅ Tenant + Super Admin | ✅ Tenant + Roles | ✅ Tenant + Roles | ✅ Tenant + Roles | ✅ `clinic_id = get_current_clinic_id()` | ✅ `user_has_any_role()` |
| `notification_templates` | ✅ | ✅ Tenant + Global | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ `clinic_id IS NULL` or match | ✅ `user_has_role()` |
| `whatsapp_config` | ✅ | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ `clinic_id = get_current_clinic_id()` | ✅ `user_has_role()` |
| `jobs` | ✅ | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ `clinic_id = get_current_clinic_id()` | ✅ `user_has_role()` |
| `clinic_communication_settings` | ✅ | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ Tenant + Super Admin | ✅ `clinic_id = get_current_clinic_id()` | ✅ `user_has_role()` |
| `reviews` | ✅ | ✅ Public (approved) + Tenant | ✅ Patient only | ✅ Patient only | ❌ | ✅ via patient join | ✅ `patient_id` match |
| `booking_events` | ✅ | ✅ Service role only | ✅ Service role only | ❌ | ❌ | ✅ `clinic_id` | ✅ Service role |
| `booking_idempotency` | ✅ | ✅ Tenant | ✅ Tenant | ✅ Tenant | ❌ | ✅ `clinic_id` | ✅ Tenant |
| `data_deletion_requests` | ✅ | ✅ Self | ✅ Self | ❌ | ❌ | ✅ `patient_id` match | ✅ `auth_uid` match |
| `subscription_plans` | ✅ | ✅ Public | ✅ Platform staff | ✅ Platform staff | ✅ Platform staff | ❌ Global | ✅ `is_platform_staff()` |
| `credit_notes` | ✅ | ✅ Tenant + Super Admin | ✅ Tenant + Roles | ✅ Tenant + Roles | ✅ Tenant + Roles | ✅ `clinic_id = get_current_clinic_id()` | ✅ `user_has_role()` |
| `billing_events` | ✅ | ✅ Tenant + Super Admin | ✅ Tenant + Platform | ✅ Tenant + Platform | ✅ Platform staff | ✅ `clinic_id = get_current_clinic_id()` | ✅ `is_platform_staff()` |
| `payment_attempts` | ✅ | ✅ Tenant + Platform | ✅ Tenant + Platform | ✅ Platform staff | ❌ | ✅ `clinic_id = get_current_clinic_id()` | ✅ `is_platform_staff()` |
| `usage_counters` | ✅ | ✅ Tenant + Platform | ✅ Tenant + Platform | ✅ Tenant + Platform | ✅ Tenant + Platform | ✅ `clinic_id = get_current_clinic_id()` | ✅ `is_platform_staff()` |
| `feature_flags` | ✅ | ✅ Public | ✅ Platform staff | ✅ Platform staff | ✅ Platform staff | ❌ Global | ✅ `is_platform_staff()` |
| `announcements` | ✅ | ✅ Public | ✅ Platform staff | ✅ Platform staff | ✅ Platform staff | ❌ Global | ✅ `is_platform_staff()` |
| `support_tickets` | ✅ | ✅ Tenant + Platform | ✅ Tenant + Platform | ✅ Tenant + Platform | ❌ | ✅ `clinic_id = get_current_clinic_id()` | ✅ `is_platform_staff()` |
| `support_ticket_messages` | ✅ | ✅ Ticket member + Platform | ✅ Ticket member + Platform | ✅ Ticket member + Platform | ❌ | ✅ via ticket join | ✅ `is_platform_staff()` |
| `impersonation_sessions` | ✅ | ✅ Platform staff | ✅ Platform staff | ✅ Platform staff | ✅ Platform staff | ❌ Global | ✅ `is_platform_staff()` |
| `system_status` | ✅ | ✅ Public | ✅ Platform staff | ✅ Platform staff | ✅ Platform staff | ❌ Global | ✅ `is_platform_staff()` |
| `platform_events` | ✅ | ✅ Platform staff | ✅ **ANY authenticated** | ❌ | ❌ | ❌ | ❌ **SECURITY GAP** |
| `payment_provider_accounts` | ✅ | ✅ Platform staff | ✅ Platform staff | ✅ Platform staff | ✅ Platform staff | ❌ Global | ✅ `is_platform_staff()` |

### 8.2 RLS Policy Summary Statistics

| Policy Type | Count | Tables |
|-------------|-------|--------|
| Tenant Isolation (SELECT) | 25+ | All core business tables |
| Role-Based INSERT | 15+ | Appointments, waitlist, invoices, etc. |
| Role-Based UPDATE | 15+ | Multi-role granular policies |
| Role-Based DELETE | 10+ | Owner/manager only |
| Sensitive Data Access | 2+ | Medical records, patient profiles |
| Public Read | 8+ | Clinics, doctors, services, reviews, announcements, feature flags, system status |
| Platform Staff | 10+ | Billing, platform operations |
| **Total** | **70+** | |

---

## 9. RLS Policy Testing Results

### 9.1 Testing Methodology

Due to the absence of a live Supabase instance, testing was performed via **static SQL analysis** of all RLS policies. Dynamic testing would require:
- Docker Desktop with Supabase
- Seeded test data (Clinic A, Clinic B, test users for each role)
- SQL queries executed under different user contexts

### 9.2 Tenant Isolation Testing

| Test Case | Expected Result | Static Analysis Result | Status |
|-----------|----------------|----------------------|--------|
| User A (Clinic 1) cannot see Clinic 2 patients | Empty result | `patients_tenant_isolation` filters by `clinic_id = get_current_clinic_id()` | ✅ PASS |
| Super admin sees all clinics | All rows | `OR user_has_role(id, 'super_admin')` bypass in all tenant policies | ✅ PASS |
| Doctor sees only assigned clinic | Clinic-specific rows | `clinic_id = get_current_clinic_id()` with `doctor_id` filter | ✅ PASS |
| Receptionist cannot see other clinics | Empty result | Same tenant isolation applies to all roles | ✅ PASS |
| Owner can switch active clinic | Correct clinic data | `set_active_clinic()` validates membership before setting context | ✅ PASS |

### 9.3 Role Isolation Testing

| Test Case | Expected Result | Static Analysis Result | Status |
|-----------|----------------|----------------------|--------|
| Nurse cannot delete patients | Forbidden | No delete policy for patients; RLS blocks | ✅ PASS |
| Receptionist cannot create medical records | Forbidden | No INSERT policy for medical_records | ✅ PASS |
| Doctor cannot update other doctors' schedules | Forbidden | `doctor_working_hours` policies use `doctor_id` join | ✅ PASS |
| Support cannot view sensitive medical records | Forbidden | `medical_records_sensitive_access` blocks non-owner/manager/doctor | ✅ PASS |
| Patient cannot access other patients' data | Forbidden | `patients_self_read` policy uses `auth_uid` | ✅ PASS |
| Patient cannot view other patients | Forbidden | Only `patients_self_read` and tenant policies exist | ✅ PASS |

### 9.4 Policy Testing Issues

| ID | Issue | Severity | Details |
|----|-------|----------|---------|
| RLS-T1 | `platform_events` INSERT allows any authenticated user | **HIGH** | `FOR INSERT WITH CHECK (true)` — no role restriction |
| RLS-T2 | `get_current_clinic_id()` returns NULL for unassigned users | **MEDIUM** | RLS policies will return no rows, but silently |
| RLS-T3 | `data_access_logs` INSERT policy is `WITH CHECK (true)` | **LOW** | Append-only by design, but lacks validation |
| RLS-T4 | No RLS testing performed dynamically | **MEDIUM** | Static analysis only; runtime behavior unverified |

---

## 10. RLS Issues Found

### 10.1 Critical Issues

#### ISSUE RLS-C1: `platform_events` allows INSERT by any authenticated user

**File**: `supabase/migrations/0019_billing_saas.sql:562`

```sql
CREATE POLICY platform_events_insert ON platform_events FOR INSERT WITH CHECK (true);
```

**Description**: Any authenticated user can insert into `platform_events`, which is a **platform-wide event log**. This is a security issue because:
1. Any user could flood the platform events table
2. Any user could insert misleading platform events
3. No role or tenant validation exists

**Recommendation**: Change to `FOR INSERT WITH CHECK (is_platform_staff())` to restrict inserts to platform staff only.

#### ISSUE RLS-C2: `get_current_clinic_id()` returns NULL for users without clinic membership

**File**: `supabase/migrations/00016_rls_remediation.sql:29-35`

```sql
CREATE OR REPLACE FUNCTION get_current_clinic_id()
RETURNS UUID LANGUAGE SQL STABLE AS $$
  SELECT COALESCE(
    NULLIF(current_setting('app.active_clinic_id', true), '')::UUID,
    (SELECT clinic_id FROM clinic_users WHERE user_id = auth.uid() AND status = 'active' ORDER BY is_owner DESC, created_at ASC LIMIT 1)
  );
$$;
```

**Description**: If a user has no active clinic membership AND `app.active_clinic_id` is not set, `get_current_clinic_id()` returns **NULL**. Since most RLS policies use `clinic_id = get_current_clinic_id()`, this means **all rows are returned** (NULL = NULL is false, but `clinic_id = NULL` evaluates to UNKNOWN, which means no rows match).

**Impact**: Users without clinic membership can see **zero rows** from tenant-isolated tables, which may be unexpected. For platform staff (super_admin/support) without a clinic, this could block access entirely.

**Recommendation**: Add explicit handling for platform staff who don't have a clinic assignment.

### 10.2 Medium Issues

#### ISSUE RLS-M1: `roles` and `permissions` tables have no RLS policies

**File**: `supabase/migrations/0006_rbac_permissions.sql`

**Description**: The `roles`, `permissions`, and `role_permissions` tables are created but **RLS is never enabled** and **no policies are defined**. This means:
1. If RLS is enabled on these tables, **all access is blocked** (RLS default-deny)
2. If RLS is NOT enabled, **any user can read/write** role and permission data
3. The `00014_rls_policies.sql` migration only enables RLS on business tables, not on RBAC tables

**Risk**: If RLS is enabled on `roles` without policies, the entire RBAC system breaks. If RLS is not enabled, role data is exposed to all users.

**Recommendation**: Either enable RLS with explicit policies or document that these tables are intentionally unprotected.

#### ISSUE RLS-M2: `jobs` table has `clinic_id` but RLS isolation needs verification

**File**: `supabase/migrations/0017_communication_engagement.sql:16`

```sql
ALTER TABLE jobs ADD COLUMN clinic_id UUID REFERENCES clinics(id) ON DELETE CASCADE;
```

**Description**: The `jobs` table gained a `clinic_id` column, and RLS policies were added (`jobs_tenant_isolation`). However, **existing jobs** created before this migration may have `clinic_id = NULL`, which could cause them to be invisible to all users under tenant isolation policies.

**Recommendation**: Add a backfill to assign `NULL` clinic jobs to a system-wide context or delete them.

#### ISSUE RLS-M3: No RLS testing performed dynamically

All RLS policies have been analyzed statically but **never tested at runtime**. The static analysis confirms policy logic is correct, but edge cases (e.g., multi-clinic users, NULL contexts, concurrent access) remain unverified.

**Recommendation**: Set up a test environment with Supabase and run dynamic RLS tests.

### 10.3 Low Issues

#### ISSUE RLS-L1: `data_access_logs.clinic_id` may not always be populated

**File**: `supabase/migrations/0012_audit_security.sql:19-30`

**Description**: While `data_access_logs.clinic_id` is defined as `NOT NULL` in the migration, the `log_super_admin_access()` trigger uses `get_current_clinic_id()` which can return NULL. If the trigger runs when `get_current_clinic_id()` returns NULL, the INSERT may fail.

**Recommendation**: Add NULL handling in the `log_super_admin_access()` function or use `current_setting` directly.

---

## 11. Multi-Tenancy Audit

### 11.1 Tenant Architecture

```
Organization (0003)
  └── Clinic (0005)
       ├── Clinic Users (0005) — membership with roles
       ├── Appointments (0008) — tenant-scoped via clinic_id
       ├── Patients (0007) — tenant-scoped via clinic_id
       ├── Doctors (0007) — tenant-scoped via clinic_id
       ├── Services (0007) — tenant-scoped via clinic_id
       ├── ...
       └── Subscription (0010) — 1:1 with clinic
```

### 11.2 Tenant Isolation Mechanisms

| Mechanism | Implementation | Coverage |
|-----------|---------------|----------|
| `clinic_id` column | Present on all tenant-scoped tables | ✅ Complete |
| RLS policies | `clinic_id = get_current_clinic_id()` | ✅ 25+ tables |
| `get_current_clinic_id()` | Session context + fallback | ⚠️ NULL risk |
| `set_active_clinic()` | SECURITY DEFINER with validation | ✅ Complete |
| Foreign keys | `ON DELETE CASCADE` to clinics | ✅ Complete |
| Appointment sequences | Per-clinic, per-year counter | ✅ Complete |
| `appointment_number` | `APT-{year}-{6-digit}` per clinic | ✅ Unique |

### 11.3 Platform-Wide vs. Tenant-Scoped Tables

| Category | Tables | Access |
|----------|--------|--------|
| **Platform-wide** | `subscription_plans`, `feature_flags`, `announcements`, `system_status`, `platform_events`, `payment_provider_accounts` | Platform staff only |
| **Tenant-scoped** | All core business tables | Clinic members only |
| **User-scoped** | `users`, `clinic_users`, `roles`, `permissions` | Depends on RLS |

### 11.4 Multi-Tenancy Risks

| Risk | Severity | Details |
|------|----------|---------|
| Super admin sees all clinics | Expected | By design — `OR user_has_role(id, 'super_admin')` |
| `get_current_clinic_id()` returns first clinic | Medium | Non-deterministic for multi-clinic users |
| No tenant isolation on RBAC tables | High | `roles`/`permissions` have no RLS policies |
| Platform events lack tenant isolation | High | `platform_events` INSERT has no restrictions |
| Support staff operate across tenants | Expected | `is_platform_staff()` enables cross-tenant access |

---

## 12. Patient Data Privacy Audit

### 12.1 Sensitive Data Inventory

| Table | Column | Classification | Encryption | RLS Protection |
|-------|--------|---------------|------------|----------------|
| `patients` | `national_id` | Sensitive | ❌ Plain text | ✅ Tenant isolation |
| `patients` | `date_of_birth` | Sensitive | ❌ Plain text | ✅ Tenant isolation |
| `patients` | `notes` | Sensitive | ❌ Plain text | ✅ Tenant isolation |
| `patients` | `phone` | Private | ❌ Plain text | ✅ Tenant isolation |
| `patients` | `email` | Private | ❌ Plain text | ✅ Tenant isolation |
| `patients` | `identity_hash` | Sensitive | ✅ SHA-256 hash | ✅ Tenant isolation |
| `medical_records` | `content` | Sensitive | ❌ Plain text | ✅ Classification-based RLS |
| `medical_records` | `record_type` | Sensitive | ❌ Plain text | ✅ Classification-based RLS |
| `attachments` | `file_url` | Sensitive | ❌ Plain text | ✅ Tenant isolation |
| `data_access_logs` | `action`, `entity_id` | Audit | — | ✅ Append-only RLS |

### 12.2 Patient Data Privacy Findings

#### ISSUE PRIVACY-1: Patient PII stored in plain text

**Severity**: **HIGH**

All patient sensitive data (`national_id`, `date_of_birth`, `notes`, `phone`, `email`, `medical_records.content`) is stored in **plain text** in PostgreSQL. There is **no column-level encryption** at the application or database level.

**Risk**: If the database is compromised, all patient PII is immediately accessible. This is a critical HIPAA and GDPR compliance gap.

**Recommendation**: Implement column-level encryption using:
1. Application-level encryption before storing (using `pgcrypto` already enabled)
2. PostgreSQL TDE (Transparent Data Encryption) at the Supabase level
3. Envelope encryption with a key management system

#### ISSUE PRIVACY-2: `identity_hash` uses SHA-256 without salt

**Severity**: **MEDIUM**

```sql
identity_hash TEXT UNIQUE  -- SHA-256 hash of phone+email+national_id
```

SHA-256 is a fast hash function, making it vulnerable to rainbow table attacks. Without a salt, identical patients will have identical hashes.

**Recommendation**: Use a salted hash or use `pgcrypto`'s `crypt()` function with a work factor.

#### ISSUE PRIVACY-3: No data access logging for all sensitive reads

**Severity**: **MEDIUM**

Only `super_admin` access to sensitive tables is logged via triggers (`log_super_admin_access`). Regular clinic staff access to patient data, medical records, and patient profiles is **not logged** in `data_access_logs`.

**Recommendation**: Add logging triggers for all access to sensitive data, not just super admin access.

### 12.3 GDPR/HIPAA Compliance Status

| Requirement | Status | Details |
|-------------|--------|---------|
| Data deletion requests | ✅ Implemented | `data_deletion_requests` table |
| Data access logging | ⚠️ Partial | Super admin only |
| Column-level encryption | ❌ Missing | Plain text storage |
| Consent tracking | ✅ Implemented | `patients.consent_for_contact` |
| Audit trail | ✅ Implemented | `audit_logs`, `data_access_logs` |
| Data portability | ❌ Not implemented | No export mechanism |
| Right to be forgotten | ⚠️ Partial | Deletion request exists but no data wiping procedure |

---

## 13. Double-Booking Prevention Analysis

### 13.1 EXCLUDE Constraint

**File**: `supabase/migrations/0008_scheduling_engine.sql:49-53`

```sql
CONSTRAINT no_double_booking EXCLUDE USING gist (
  doctor_id WITH =,
  tstzrange(start_time, end_time) WITH &&
)
```

### 13.2 How It Works

1. **Extension**: Uses `btree_gist` (enabled in migration 0001)
2. **Index Type**: GiST (Generalized Search Tree) — supports range operations
3. **Operator**: `&&` (overlap) — checks if two time ranges overlap
4. **Equality**: `doctor_id WITH =` — constrains overlap to the same doctor

When inserting or updating an appointment, PostgreSQL evaluates:
- Does any existing appointment for the same `doctor_id` have a time range that overlaps with the new appointment's `tstzrange(start_time, end_time)`?
- If yes, the constraint violation **rejects the insert/update**.

### 13.3 Effectiveness

| Scenario | Prevented? | Notes |
|----------|:----------:|---------|
| Same doctor, overlapping time | ✅ YES | Core functionality |
| Same doctor, adjacent time slots | ✅ YES | `end_time` of first = `start_time` of second (no overlap) |
| Different doctors, same time | ✅ YES | Different `doctor_id`, no conflict |
| Same doctor, different clinics | ⚠️ NO | `clinic_id` not in constraint |
| Deleted appointments | ✅ YES | `deleted_at` IS NULL filter in app code, but constraint applies to all rows including deleted |

### 13.4 Limitations

1. **No clinic consideration**: The constraint only checks `doctor_id`, not `clinic_id`. A doctor could theoretically be double-booked across different clinics if both clinics have the same doctor.
2. **Deleted appointments included**: The constraint applies to ALL rows, including soft-deleted ones. The application filters with `deleted_at IS NULL`, but the constraint itself does not.
3. **No concurrency guard**: The constraint uses an exclusion index, which is serializable, but concurrent inserts could potentially slip through if the index is not updated atomically.

### 13.5 Application-Level Double-Booking Prevention

**File**: `apps/web/src/app/api/appointments/route.ts:86-98`

```typescript
const { data: existingAppt } = await supabase
  .from('appointments')
  .select('id')
  .eq('doctor_id', doctor_id)
  .gte('start_time', start_time)
  .lt('start_time', end_time)
  .is('deleted_at', null)
  .in('status', ['pending', 'confirmed', 'checked_in', 'waiting', 'in_progress'])
  .limit(1);
```

The application also performs a **pre-check** before creating an appointment, filtering for non-deleted appointments with active statuses. This provides a second layer of defense.

### 13.6 Double-Booking Assessment

| Layer | Status | Strength |
|-------|:------:|----------|
| Database EXCLUDE constraint | ✅ Active | **Strong** — atomic, database-level |
| Application pre-check | ✅ Active | **Medium** — race condition possible |
| Soft delete handling | ⚠️ Partial | Constraint includes deleted rows |
| Clinic-level isolation | ❌ Missing | Constraint doesn't check `clinic_id` |

**Overall**: The double-booking prevention is **effective** with the EXCLUDE constraint as the primary defense and the application pre-check as secondary. The main gap is the lack of `clinic_id` in the constraint.

---

## 14. Database Risks

### 14.1 Complete Risk Register

| ID | Risk | Severity | Category | Details | Mitigation |
|----|------|:--------:|----------|---------|------------|
| DB-01 | No column-level encryption for PII | **HIGH** | Privacy | Patient PII stored in plain text | Implement encryption-at-rest or application-level encryption |
| DB-02 | `platform_events` INSERT unrestricted | **HIGH** | Security | Any authenticated user can insert | Restrict to `is_platform_staff()` |
| DB-03 | RBAC tables have no RLS policies | **HIGH** | Security | `roles`, `permissions` tables unprotected | Enable RLS or document as intentional |
| DB-04 | `get_current_clinic_id()` returns NULL | **MEDIUM** | Multi-tenancy | RLS policies fail silently with NULL context | Add platform staff handling |
| DB-05 | `data_access_logs.clinic_id` nullable | **MEDIUM** | Audit | Audit gap for some access logs | Ensure NOT NULL or handle NULL in trigger |
| DB-06 | No email verification | **MEDIUM** | Authentication | `enable_autoconfirm = true` in config | Disable auto-confirm before production |
| DB-07 | No partial index on `deleted_at` | **LOW** | Performance | Soft delete queries may be slower | Add partial indexes on frequently deleted tables |
| DB-08 | Existing `jobs` may have NULL `clinic_id` | **LOW** | Data integrity | After migration adding `clinic_id` | Backfill or mark as system-wide |
| DB-09 | EXCLUDE constraint doesn't include `clinic_id` | **LOW** | Double-booking | Doctor could double-book across clinics | Add `clinic_id` to EXCLUDE constraint |
| DB-10 | No RLS dynamic testing | **MEDIUM** | Testing | Static analysis only | Set up test environment with Supabase |
| DB-11 | `medical_records` has no soft delete | **MEDIUM** | Compliance | Permanent deletion of medical records | Add soft delete columns |
| DB-12 | `attachments` has no soft delete | **LOW** | Compliance | Permanent deletion of documents | Add soft delete columns |
| DB-13 | `identity_hash` uses unsalted SHA-256 | **MEDIUM** | Privacy | Vulnerable to rainbow table attacks | Use salted hash with `pgcrypto` |
| DB-14 | No data access logging for staff | **MEDIUM** | Audit | Only super admin access is logged | Add triggers for all sensitive data access |
| DB-15 | No column-level encryption on medical records | **HIGH** | Privacy | `content` field stored in plain text | Implement encryption |
| DB-16 | `platform_events` SELECT restricted to platform staff | **MEDIUM** | Security | Any user can INSERT but only staff can SELECT | Already partially mitigated |
| DB-17 | Storage quota exceeds Supabase limit | **MEDIUM** | Configuration | 20MB document limit vs 10MB Supabase limit | Align limits or increase Supabase limit |
| DB-18 | No RLS on `roles`/`permissions` tables | **HIGH** | Security | If RLS enabled, RBAC system breaks | Add RLS policies or document |

### 14.2 Risk Heatmap

| | High Severity | Medium Severity | Low Severity |
|---|:---:|:---:|:---:|
| **Security** | DB-02, DB-03, DB-18 | DB-16 | — |
| **Privacy** | DB-01, DB-15 | DB-06, DB-13, DB-14 | — |
| **Multi-tenancy** | — | DB-04, DB-10 | DB-09 |
| **Compliance** | — | DB-05, DB-07, DB-11, DB-12 | — |
| **Performance** | — | — | DB-07, DB-08 |
| **Configuration** | — | DB-17 | — |

### 14.3 Priority Remediation Order

1. **Immediate (Before Production)**:
   - DB-01: Implement column-level encryption for PII
   - DB-02: Restrict `platform_events` INSERT to platform staff
   - DB-03: Add RLS policies to RBAC tables or disable RLS on them
   - DB-06: Disable email auto-confirm
   - DB-15: Encrypt medical record content

2. **Short-term (Within 2 weeks)**:
   - DB-13: Replace SHA-256 with salted hash
   - DB-14: Add data access logging for all staff
   - DB-04: Fix `get_current_clinic_id()` NULL handling
   - DB-11: Add soft delete to `medical_records`

3. **Medium-term (Within 1 month)**:
   - DB-05: Ensure `data_access_logs.clinic_id` NOT NULL
   - DB-12: Add soft delete to `attachments`
   - DB-09: Add `clinic_id` to EXCLUDE constraint
   - DB-07: Add partial indexes on `deleted_at`
   - DB-10: Set up dynamic RLS testing environment

---

## 15. Database Audit Conclusions

### Database Strengths

1. **RLS Coverage**: 70+ policies across ~40 tables provide comprehensive tenant isolation
2. **EXCLUDE Constraint**: The `no_double_booking` constraint is an excellent example of database-level data integrity enforcement
3. **Soft Delete Pattern**: Consistent `deleted_at`, `deleted_by`, `deletion_reason` columns across core tables
4. **Audit Trail**: `audit_logs` and `data_access_logs` provide immutable access records
5. **Function Design**: `SECURITY DEFINER` functions properly handle privilege escalation
6. **Index Strategy**: 48+ indexes with partial conditions for optimal performance
7. **Foreign Key Integrity**: ~75 foreign keys with appropriate cascade/SET NULL behavior

### Critical Gaps

1. **No encryption**: All sensitive patient data is stored in plain text — **this must be addressed before any production deployment involving real patient data**
2. **`platform_events` security hole**: Any authenticated user can insert platform-wide events
3. **RBAC tables unprotected**: `roles` and `permissions` tables have no RLS policies
4. **No dynamic RLS testing**: All policies are verified statically but never tested at runtime

### Final Verdict

The COS database architecture is **well-designed** with strong multi-tenancy enforcement through RLS policies, proper constraint usage, and comprehensive indexing. The EXCLUDE constraint for double-booking prevention is a standout feature. However, **plain text storage of patient PII** and the **`platform_events` INSERT vulnerability** are critical issues that must be resolved before handling any real patient data in production.

---

*Report generated: September 10, 2026*  
*Auditor: COS Database Security Team*  
*Classification: Confidential — Contains database security vulnerability details*
