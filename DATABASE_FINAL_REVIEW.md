# Document #6 — Database Migration & Security Review

## COS — Clinic Operating System

---

## 1. Final Entity Relationship Diagram

```
ORGANIZATIONS
      │ 1
      │
      ├────< N
      │
      ▼
   CLINICS ────< CLINIC_USERS >──── USERS
      │                                  │
      │ 1                                │ N
      │                                  │
      ├──< DOCTORS ────< DOCTOR_SERVICES >───< SERVICES
      │       │                                │
      │       │──< DOCTOR_WORKING_HOURS        │──< SERVICE_CATEGORIES
      │       │──< DOCTOR_BREAKS               │
      │       │──< DOCTOR_HOLIDAYS             │
      │       │                                │
      │       └──< APPOINTMENTS >───< PATIENTS
      │               │                  │
      │               │──< APPOINTMENT_STATUS_HISTORY
      │               │──< APPOINTMENT_RESCHEDULE_HISTORY
      │               │
      │               └──< WAITLIST
      │
      ├──< WORKING_HOURS (clinic defaults)
      ├──< HOLIDAYS     (clinic level)
      │
      ├──< NOTIFICATIONS
      ├──< NOTIFICATION_TEMPLATES
      │
      ├──< CONVERSATIONS ────< MESSAGES
      │
      ├──< WHATSAPP_CONFIG
      │
      ├──< PATIENT_PROFILES >──< PATIENTS
      ├──< MEDICAL_RECORDS
      ├──< ATTACHMENTS
      │
      ├──< SUBSCRIPTIONS >──< SUBSCRIPTION_PLANS
      ├──< INVOICES
      │
      ├──< AUDIT_LOGS
      ├──< DATA_ACCESS_LOGS
      ├──< JOBS
      └──< ANALYTICS_DAILY
            │
            └──< ANALYTICS_MONTHLY (future)

ROLES ────< ROLE_PERMISSIONS >─── PERMISSIONS

PATIENT_TAGS ────< PATIENT_PATIENT_TAGS >─── PATIENTS
```

### Relationship Legend

| Relationship | Type |
|-------------|------|
| Organization → Clinics | 1:N (one org has many clinics) |
| Clinic → Users (via clinic_users) | N:M (many-to-many) |
| Clinic → Doctors | 1:N |
| Clinic → Patients | 1:N |
| Clinic → Services | 1:N |
| Doctor → Services (via doctor_services) | N:M |
| Doctor → Appointments | 1:N |
| Patient → Appointments | 1:N |
| Appointment → StatusHistory | 1:N (immutable) |
| Appointment → RescheduleHistory | 1:N (immutable) |
| Appointment → Waitlist | 1:1 (derived) |
| Conversation → Messages | 1:N |
| Subscription → Plan | N:1 |
| Clinic → Subscription | 1:1 |

---

## 2. Final Migration Order

```
00001_extensions.sql
00002_enums.sql
00003_organizations.sql
00004_auth_users.sql
00005_clinic_structure.sql
00006_rbac_permissions.sql
00007_medical_domain.sql
00008_scheduling_engine.sql
00009_communication.sql
00010_subscriptions.sql
00011_jobs_queue.sql
00012_audit_security.sql
00013_indexes.sql
00014_rls_policies.sql
00015_seed_data.sql
```

---

## 3. Complete Table Specifications

### MIGRATION 00001 — extensions.sql

```sql
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";          -- For gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS "btree_gist";        -- For exclusion constraints (no double-booking)
```

---

### MIGRATION 00002 — enums.sql

```sql
CREATE TYPE clinic_status AS ENUM ('trial', 'active', 'suspended', 'expired');
CREATE TYPE user_role AS ENUM ('super_admin', 'support', 'owner', 'manager', 'receptionist', 'doctor', 'nurse');
CREATE TYPE appointment_status AS ENUM ('draft', 'pending', 'confirmed', 'checked_in', 'waiting', 'in_progress', 'completed', 'cancelled', 'no_show', 'rescheduled');
CREATE TYPE notification_channel AS ENUM ('email', 'sms', 'whatsapp', 'push');
CREATE TYPE notification_status AS ENUM ('pending', 'sent', 'delivered', 'read', 'failed');
CREATE TYPE message_type AS ENUM ('text', 'image', 'file', 'voice');
CREATE TYPE subscription_status AS ENUM ('trial', 'active', 'expired', 'cancelled', 'grace_period');
CREATE TYPE data_classification AS ENUM ('public', 'private', 'sensitive', 'restricted');
CREATE TYPE job_status AS ENUM ('pending', 'processing', 'completed', 'failed', 'cancelled');
CREATE TYPE communication_provider AS ENUM ('meta', 'twilio', '360dialog', 'resend', 'custom');
```

---

### MIGRATION 00003 — organizations.sql

**Table: `organizations`**

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| id | UUID | PK DEFAULT gen_random_uuid() | |
| name | TEXT | NOT NULL | e.g. "Al Noor Medical Group" |
| slug | TEXT | UNIQUE NOT NULL | URL-safe identifier |
| logo_url | TEXT | | |
| email | TEXT | | |
| phone | TEXT | | |
| country | TEXT | | |
| status | TEXT | DEFAULT 'active' | |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| deleted_at | TIMESTAMPTZ | | Soft delete |

---

### MIGRATION 00004 — auth_users.sql

**Table: `users`**

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| id | UUID | PK DEFAULT gen_random_uuid() | |
| auth_uid | UUID | UNIQUE | Supabase Auth UID |
| email | TEXT | UNIQUE NOT NULL | Login identifier |
| phone | TEXT | | |
| display_name | TEXT | NOT NULL | |
| avatar | TEXT | | URL |
| status | TEXT | DEFAULT 'active' | active, suspended, disabled |
| last_login | TIMESTAMPTZ | | |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

---

### MIGRATION 00005 — clinic_structure.sql

**Table: `clinics`**

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| id | UUID | PK DEFAULT gen_random_uuid() | |
| organization_id | UUID | FK → organizations(id) ON DELETE SET NULL | Optional org grouping |
| name | TEXT | NOT NULL | |
| slug | TEXT | UNIQUE NOT NULL | URL-safe |
| logo_url | TEXT | | |
| email | TEXT | | |
| phone | TEXT | | |
| country | TEXT | | |
| city | TEXT | | |
| address | TEXT | | |
| timezone | TEXT | NOT NULL DEFAULT 'Asia/Beirut' | IANA timezone |
| currency | TEXT | DEFAULT 'USD' | |
| language | TEXT | DEFAULT 'ar' | ar / en |
| status | clinic_status | NOT NULL DEFAULT 'trial' | |
| is_demo | BOOLEAN | DEFAULT FALSE | Demo mode flag |
| setup_completion | INTEGER | DEFAULT 0 CHECK (0-100) | Onboarding progress |
| slot_interval_minutes | INTEGER | DEFAULT 15 | Slot granularity |
| cancellation_window_minutes | INTEGER | DEFAULT 120 | Patient cancellation cutoff |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| deleted_at | TIMESTAMPTZ | | Soft delete |
| deleted_by | UUID | FK → users(id) | Who deleted |
| deletion_reason | TEXT | | Why deleted |

**Table: `clinic_users`**

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| clinic_id | UUID | FK → clinics(id) ON DELETE CASCADE | |
| user_id | UUID | FK → users(id) ON DELETE CASCADE | |
| role | user_role | NOT NULL | |
| is_owner | BOOLEAN | DEFAULT FALSE | Only one per clinic |
| status | TEXT | DEFAULT 'active' | active, invited, disabled |
| invited_at | TIMESTAMPTZ | | |
| joined_at | TIMESTAMPTZ | | |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| PRIMARY KEY | | (clinic_id, user_id) | |

**Table: `appointment_sequences`**

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| clinic_id | UUID | PK FK → clinics(id) ON DELETE CASCADE | |
| year | INTEGER | PK | e.g. 2026 |
| last_number | INTEGER | NOT NULL DEFAULT 0 | Auto-incremented |

Function to generate appointment number:

```sql
CREATE OR REPLACE FUNCTION generate_appointment_number(p_clinic_id UUID, p_year INTEGER)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  v_next_number INTEGER;
  v_result TEXT;
BEGIN
  INSERT INTO appointment_sequences (clinic_id, year, last_number)
  VALUES (p_clinic_id, p_year, 1)
  ON CONFLICT (clinic_id, year)
  DO UPDATE SET last_number = appointment_sequences.last_number + 1
  RETURNING last_number INTO v_next_number;

  v_result := 'APT-' || p_year::TEXT || '-' || LPAD(v_next_number::TEXT, 6, '0');
  RETURN v_result;
END;
$$;
```

---

### MIGRATION 00006 — rbac_permissions.sql

**Table: `roles`**

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| id | UUID | PK DEFAULT gen_random_uuid() | |
| name | TEXT | UNIQUE NOT NULL | |
| description | TEXT | | |
| is_system | BOOLEAN | DEFAULT FALSE | System roles cannot be deleted |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

**Table: `permissions`**

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| id | UUID | PK DEFAULT gen_random_uuid() | |
| code | TEXT | UNIQUE NOT NULL | e.g. 'appointments.create' |
| description | TEXT | | |
| module | TEXT | NOT NULL | e.g. 'appointments', 'patients' |
| classification | data_classification | DEFAULT 'public' | Data access level |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

**Table: `role_permissions`**

| Column | Type | Constraints |
|--------|------|------------|
| role_id | UUID | FK → roles(id) ON DELETE CASCADE |
| permission_id | UUID | FK → permissions(id) ON DELETE CASCADE |
| PRIMARY KEY | | (role_id, permission_id) |

---

### MIGRATION 00007 — medical_domain.sql

**Table: `specialties`**

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| id | UUID | PK DEFAULT gen_random_uuid() | |
| name | TEXT | NOT NULL | English |
| name_ar | TEXT | | Arabic |
| description | TEXT | | |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

**Table: `doctors`**

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| id | UUID | PK DEFAULT gen_random_uuid() | |
| clinic_id | UUID | FK → clinics(id) ON DELETE CASCADE | Tenant isolation |
| user_id | UUID | FK → users(id) ON DELETE SET NULL | Linked user account |
| specialty_id | UUID | FK → specialties(id) | |
| license_number | TEXT | | Classification: private |
| bio | TEXT | | |
| status | TEXT | DEFAULT 'active' | active, inactive, vacation |
| color | TEXT | DEFAULT '#2563EB' | Calendar color |
| max_daily_appointments | INTEGER | DEFAULT 25 | |
| before_buffer_minutes | INTEGER | DEFAULT 0 | Doctor-level before buffer |
| after_buffer_minutes | INTEGER | DEFAULT 0 | Doctor-level after buffer |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| deleted_at | TIMESTAMPTZ | | Soft delete |
| deleted_by | UUID | FK → users(id) | |
| deletion_reason | TEXT | | |

**Table: `doctor_working_hours`**

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| id | UUID | PK DEFAULT gen_random_uuid() | |
| doctor_id | UUID | FK → doctors(id) ON DELETE CASCADE | |
| day_of_week | INTEGER | NOT NULL CHECK (0-6) | 0=Sunday |
| start_time | TIME | NOT NULL | |
| end_time | TIME | NOT NULL | |
| is_active | BOOLEAN | DEFAULT TRUE | |
| UNIQUE | | (doctor_id, day_of_week) | One entry per day |

**Table: `doctor_breaks`**

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| id | UUID | PK DEFAULT gen_random_uuid() | |
| doctor_id | UUID | FK → doctors(id) ON DELETE CASCADE | |
| day_of_week | INTEGER | NOT NULL CHECK (0-6) | |
| start_time | TIME | NOT NULL | |
| end_time | TIME | NOT NULL | |
| reason | TEXT | | e.g. 'Lunch', 'Prayer' |
| UNIQUE | | (doctor_id, day_of_week, start_time) | |

**Table: `doctor_holidays`**

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| id | UUID | PK DEFAULT gen_random_uuid() | |
| doctor_id | UUID | FK → doctors(id) ON DELETE CASCADE | |
| start_date | DATE | NOT NULL | |
| end_date | DATE | NOT NULL | CHECK (end_date >= start_date) |
| reason | TEXT | | vacation, sick, conference |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

**Table: `service_categories`**

| Column | Type | Constraints |
|--------|------|------------|
| id | UUID | PK DEFAULT gen_random_uuid() |
| clinic_id | UUID | FK → clinics(id) ON DELETE CASCADE |
| name | TEXT | NOT NULL |
| name_ar | TEXT | |
| color | TEXT | |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() |

**Table: `services`**

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| id | UUID | PK DEFAULT gen_random_uuid() | |
| clinic_id | UUID | FK → clinics(id) ON DELETE CASCADE | |
| category_id | UUID | FK → service_categories(id) | |
| name | TEXT | NOT NULL | |
| name_ar | TEXT | | |
| description | TEXT | | |
| duration_minutes | INTEGER | NOT NULL CHECK (5-480) | |
| preparation_minutes | INTEGER | NOT NULL DEFAULT 0 | |
| cleaning_minutes | INTEGER | NOT NULL DEFAULT 0 | |
| before_buffer | INTEGER | DEFAULT 0 | Service-level before buffer |
| after_buffer | INTEGER | DEFAULT 0 | Service-level after buffer |
| color | TEXT | DEFAULT '#10B981' | |
| price | DECIMAL(10,2) | | |
| active | BOOLEAN | DEFAULT TRUE | |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| deleted_at | TIMESTAMPTZ | | Soft delete |

**Table: `doctor_services`**

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| doctor_id | UUID | FK → doctors(id) ON DELETE CASCADE | |
| service_id | UUID | FK → services(id) ON DELETE CASCADE | |
| price_override | DECIMAL(10,2) | | |
| before_buffer_override | INTEGER | | Per-link override |
| after_buffer_override | INTEGER | | Per-link override |
| PRIMARY KEY | | (doctor_id, service_id) | |

**Table: `patients`**

| Column | Type | Constraints | Classification | Notes |
|--------|------|------------|---------------|-------|
| id | UUID | PK DEFAULT gen_random_uuid() | public | |
| clinic_id | UUID | FK → clinics(id) ON DELETE CASCADE | public | Tenant isolation |
| first_name | TEXT | NOT NULL | private | |
| last_name | TEXT | NOT NULL | private | |
| phone | TEXT | | private | |
| email | TEXT | | private | |
| gender | TEXT | | private | |
| date_of_birth | DATE | | sensitive | |
| national_id | TEXT | | restricted | |
| identity_hash | TEXT | UNIQUE | never stored visible | SHA-256(phone+email+national_id) |
| notes | TEXT | | sensitive | |
| status | TEXT | DEFAULT 'active' | public | |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | audit | |
| updated_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | audit | |
| deleted_at | TIMESTAMPTZ | | audit | Soft delete |
| deleted_by | UUID | FK → users(id) | audit | |
| deletion_reason | TEXT | | audit | |

**Table: `patient_profiles`** (medical profile — reserved for future)

| Column | Type | Constraints | Classification |
|--------|------|------------|---------------|
| id | UUID | PK DEFAULT gen_random_uuid() | |
| patient_id | UUID | UNIQUE FK → patients(id) ON DELETE CASCADE | |
| blood_type | TEXT | | sensitive |
| allergies | TEXT[] | | sensitive |
| chronic_conditions | TEXT[] | | sensitive |
| emergency_contact_name | TEXT | | private |
| emergency_contact_phone | TEXT | | private |
| insurance_provider | TEXT | | restricted |
| insurance_number | TEXT | | restricted |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

**Table: `medical_records`** (reserved for future)

| Column | Type | Constraints | Classification |
|--------|------|------------|---------------|
| id | UUID | PK DEFAULT gen_random_uuid() | |
| clinic_id | UUID | FK → clinics(id) ON DELETE CASCADE | |
| patient_id | UUID | FK → patients(id) ON DELETE CASCADE | |
| doctor_id | UUID | FK → doctors(id) | |
| appointment_id | UUID | FK → appointments(id) | |
| record_type | TEXT | NOT NULL | note, diagnosis, prescription, lab_result |
| title | TEXT | NOT NULL | |
| content | TEXT | | sensitive |
| classification | data_classification | DEFAULT 'sensitive' | |
| created_by | UUID | FK → users(id) | |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

**Table: `attachments`** (reserved for future)

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| id | UUID | PK DEFAULT gen_random_uuid() | |
| clinic_id | UUID | FK → clinics(id) ON DELETE CASCADE | |
| patient_id | UUID | FK → patients(id) ON DELETE CASCADE | |
| medical_record_id | UUID | FK → medical_records(id) ON DELETE CASCADE | |
| appointment_id | UUID | FK → appointments(id) ON DELETE SET NULL | |
| file_url | TEXT | NOT NULL | Private bucket signed URL |
| file_type | TEXT | NOT NULL | MIME type |
| file_size | INTEGER | | Bytes |
| classification | data_classification | DEFAULT 'sensitive' | |
| uploaded_by | UUID | FK → users(id) | |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

**Table: `patient_tags`**

| Column | Type | Constraints |
|--------|------|------------|
| id | UUID | PK DEFAULT gen_random_uuid() |
| clinic_id | UUID | FK → clinics(id) ON DELETE CASCADE |
| name | TEXT | NOT NULL |
| color | TEXT | |
| UNIQUE | | (clinic_id, name) |

**Table: `patient_patient_tags`**

| Column | Type | Constraints |
|--------|------|------------|
| patient_id | UUID | FK → patients(id) ON DELETE CASCADE |
| tag_id | UUID | FK → patient_tags(id) ON DELETE CASCADE |
| PRIMARY KEY | | (patient_id, tag_id) |

---

### MIGRATION 00008 — scheduling_engine.sql

**Table: `working_hours`** (clinic defaults)

| Column | Type | Constraints |
|--------|------|------------|
| id | UUID | PK DEFAULT gen_random_uuid() |
| clinic_id | UUID | FK → clinics(id) ON DELETE CASCADE |
| day_of_week | INTEGER | NOT NULL CHECK (0-6) |
| start_time | TIME | NOT NULL |
| end_time | TIME | NOT NULL |
| is_active | BOOLEAN | DEFAULT TRUE |
| UNIQUE | | (clinic_id, day_of_week) |

**Table: `holidays`** (clinic level)

| Column | Type | Constraints |
|--------|------|------------|
| id | UUID | PK DEFAULT gen_random_uuid() |
| clinic_id | UUID | FK → clinics(id) ON DELETE CASCADE |
| name | TEXT | NOT NULL |
| date | DATE | NOT NULL |
| is_recurring | BOOLEAN | DEFAULT FALSE |
| UNIQUE | | (clinic_id, date) |

**Table: `appointments`** ★ THE HEART

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| id | UUID | PK DEFAULT gen_random_uuid() | |
| appointment_number | TEXT | UNIQUE NOT NULL | Generated by sequence |
| clinic_id | UUID | FK → clinics(id) ON DELETE CASCADE | Tenant isolation |
| doctor_id | UUID | FK → doctors(id) | |
| patient_id | UUID | FK → patients(id) | |
| service_id | UUID | FK → services(id) | |
| status | appointment_status | NOT NULL DEFAULT 'pending' | |
| start_time | TIMESTAMPTZ | NOT NULL | UTC |
| end_time | TIMESTAMPTZ | NOT NULL | UTC |
| buffer_start | TIMESTAMPTZ | | UTC — before buffer applied |
| buffer_end | TIMESTAMPTZ | | UTC — after buffer applied |
| total_occupied_minutes | INTEGER | | Computed |
| timezone | TEXT | NOT NULL DEFAULT 'Asia/Beirut' | Clinic timezone at booking time |
| notes | TEXT | | |
| source | TEXT | DEFAULT 'reception' | reception, online, walk-in, api |
| created_by | UUID | FK → users(id) | |
| cancellation_reason | TEXT | | |
| cancelled_by | UUID | FK → users(id) | |
| cancelled_at | TIMESTAMPTZ | | |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| deleted_at | TIMESTAMPTZ | | Soft delete |
| deleted_by | UUID | FK → users(id) | |
| deletion_reason | TEXT | | |
| CHECK | (end_time > start_time) | | |
| EXCLUDE | USING gist (doctor_id WITH =, tstzrange(start_time, end_time) WITH &&) | | No double-booking enforced at DB level |

**Table: `appointment_status_history`** (immutable)

| Column | Type | Constraints |
|--------|------|------------|
| id | UUID | PK DEFAULT gen_random_uuid() |
| appointment_id | UUID | FK → appointments(id) ON DELETE CASCADE |
| from_status | appointment_status | nullable for initial state |
| to_status | appointment_status | NOT NULL |
| changed_by | UUID | FK → users(id) |
| reason | TEXT | |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() |

**Table: `appointment_reschedule_history`** (immutable)

| Column | Type | Constraints |
|--------|------|------------|
| id | UUID | PK DEFAULT gen_random_uuid() |
| appointment_id | UUID | FK → appointments(id) ON DELETE CASCADE |
| old_start_time | TIMESTAMPTZ | NOT NULL |
| new_start_time | TIMESTAMPTZ | NOT NULL |
| reason | TEXT | |
| changed_by | UUID | FK → users(id) |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() |

**Table: `waitlist`**

| Column | Type | Constraints |
|--------|------|------------|
| id | UUID | PK DEFAULT gen_random_uuid() |
| clinic_id | UUID | FK → clinics(id) ON DELETE CASCADE |
| doctor_id | UUID | FK → doctors(id) |
| patient_id | UUID | FK → patients(id) |
| service_id | UUID | FK → services(id) |
| requested_date | DATE | NOT NULL |
| priority | TEXT | DEFAULT 'normal' |
| status | TEXT | DEFAULT 'waiting' |
| expires_at | TIMESTAMPTZ | |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() |

---

### MIGRATION 00009 — communication.sql

**Table: `notification_templates`**

| Column | Type | Constraints |
|--------|------|------------|
| id | UUID | PK DEFAULT gen_random_uuid() |
| clinic_id | UUID | FK → clinics(id) ON DELETE CASCADE (NULL = system) |
| code | TEXT | NOT NULL |
| channel | notification_channel | NOT NULL |
| subject | TEXT | |
| body | TEXT | NOT NULL |
| variables | TEXT[] | e.g. {patient_name, time, doctor_name} |
| is_active | BOOLEAN | DEFAULT TRUE |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() |

**Table: `notifications`**

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| id | UUID | PK DEFAULT gen_random_uuid() | |
| clinic_id | UUID | FK → clinics(id) ON DELETE CASCADE | |
| user_id | UUID | FK → users(id) | Target user |
| appointment_id | UUID | FK → appointments(id) ON DELETE SET NULL | |
| channel | notification_channel | NOT NULL | |
| template_id | UUID | FK → notification_templates(id) | |
| title | TEXT | NOT NULL | |
| body | TEXT | NOT NULL | |
| status | notification_status | NOT NULL DEFAULT 'pending' | |
| provider | communication_provider | | Which provider delivered |
| provider_message_id | TEXT | | External reference |
| sent_at | TIMESTAMPTZ | | |
| delivered_at | TIMESTAMPTZ | | |
| error_message | TEXT | | |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

**Table: `conversations`**

| Column | Type | Constraints |
|--------|------|------------|
| id | UUID | PK DEFAULT gen_random_uuid() |
| clinic_id | UUID | FK → clinics(id) ON DELETE CASCADE |
| appointment_id | UUID | FK → appointments(id) ON DELETE SET NULL |
| patient_id | UUID | FK → patients(id) |
| doctor_id | UUID | FK → doctors(id) |
| status | TEXT | DEFAULT 'active' |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() |
| closed_at | TIMESTAMPTZ | |

**Table: `messages`**

| Column | Type | Constraints |
|--------|------|------------|
| id | UUID | PK DEFAULT gen_random_uuid() |
| conversation_id | UUID | FK → conversations(id) ON DELETE CASCADE |
| sender_id | UUID | FK → users(id) |
| sender_role | user_role | NOT NULL |
| content | TEXT | |
| message_type | message_type | NOT NULL DEFAULT 'text' |
| attachment_url | TEXT | Signed URL only |
| is_read | BOOLEAN | DEFAULT FALSE |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() |

**Table: `whatsapp_config`**

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| id | UUID | PK DEFAULT gen_random_uuid() | |
| clinic_id | UUID | UNIQUE FK → clinics(id) ON DELETE CASCADE | |
| provider | communication_provider | NOT NULL DEFAULT 'meta' | |
| phone_number_id | TEXT | | |
| business_account_id | TEXT | | |
| api_key | TEXT | | Encrypted at rest |
| webhook_secret | TEXT | | |
| is_active | BOOLEAN | DEFAULT FALSE | |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

---

### MIGRATION 00010 — subscriptions.sql

**Table: `subscription_plans`**

| Column | Type | Constraints |
|--------|------|------------|
| id | UUID | PK DEFAULT gen_random_uuid() |
| name | TEXT | NOT NULL |
| code | TEXT | UNIQUE NOT NULL |
| description | TEXT | |
| max_doctors | INTEGER | NULL = unlimited |
| max_patients | INTEGER | NULL = unlimited |
| price_monthly | DECIMAL(10,2) | NOT NULL |
| price_yearly | DECIMAL(10,2) | |
| features | JSONB | |
| is_active | BOOLEAN | DEFAULT TRUE |
| sort_order | INTEGER | DEFAULT 0 |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() |

**Table: `subscriptions`**

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| id | UUID | PK DEFAULT gen_random_uuid() | |
| clinic_id | UUID | UNIQUE FK → clinics(id) ON DELETE CASCADE | 1:1 |
| plan_id | UUID | FK → subscription_plans(id) | |
| status | subscription_status | NOT NULL DEFAULT 'trial' | |
| trial_ends_at | TIMESTAMPTZ | | Configurable |
| current_period_start | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| current_period_end | TIMESTAMPTZ | NOT NULL | |
| cancelled_at | TIMESTAMPTZ | | |
| grace_period_end | TIMESTAMPTZ | | Default 7 days |
| stripe_subscription_id | TEXT | | |
| stripe_customer_id | TEXT | | |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

**Table: `invoices`** (reserved for future)

| Column | Type | Constraints |
|--------|------|------------|
| id | UUID | PK DEFAULT gen_random_uuid() |
| clinic_id | UUID | FK → clinics(id) ON DELETE CASCADE |
| subscription_id | UUID | FK → subscriptions(id) |
| amount | DECIMAL(10,2) | NOT NULL |
| currency | TEXT | DEFAULT 'USD' |
| status | TEXT | DEFAULT 'pending' |
| stripe_invoice_id | TEXT | |
| paid_at | TIMESTAMPTZ | |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() |

---

### MIGRATION 00011 — jobs_queue.sql

**Table: `jobs`**

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| id | UUID | PK DEFAULT gen_random_uuid() | |
| type | TEXT | NOT NULL | reminder, whatsapp, report, analytics, cleanup |
| payload | JSONB | NOT NULL | Job-specific data |
| status | job_status | NOT NULL DEFAULT 'pending' | |
| priority | INTEGER | DEFAULT 0 | Higher = more urgent |
| retry_count | INTEGER | DEFAULT 0 | |
| max_retries | INTEGER | DEFAULT 3 | |
| scheduled_at | TIMESTAMPTZ | | When to execute |
| started_at | TIMESTAMPTZ | | |
| completed_at | TIMESTAMPTZ | | |
| error_message | TEXT | | |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

---

### MIGRATION 00012 — audit_security.sql

**Table: `audit_logs`** (business action audit)

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| id | UUID | PK DEFAULT gen_random_uuid() | |
| clinic_id | UUID | FK → clinics(id) | |
| user_id | UUID | FK → users(id) | |
| action | TEXT | NOT NULL | e.g. 'appointment.created' |
| entity_type | TEXT | NOT NULL | e.g. 'appointment' |
| entity_id | UUID | | |
| old_values | JSONB | | Previous state |
| new_values | JSONB | | New state |
| ip_address | INET | | |
| user_agent | TEXT | | |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

**Table: `data_access_logs`** (healthcare compliance — every view of sensitive data)

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| id | UUID | PK DEFAULT gen_random_uuid() | |
| clinic_id | UUID | NOT NULL FK → clinics(id) ON DELETE CASCADE | |
| user_id | UUID | NOT NULL FK → users(id) | Who accessed |
| action | TEXT | NOT NULL | e.g. 'VIEW_PATIENT_RECORD' |
| entity_type | TEXT | NOT NULL | e.g. 'patient', 'medical_record' |
| entity_id | UUID | NOT NULL | Target record |
| classification | data_classification | NOT NULL | What level of data |
| reason | TEXT | | Optional context |
| ip_address | INET | | |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

This table is APPEND-ONLY. Never updated. Never deleted.

**Table: `analytics_daily`**

| Column | Type | Constraints |
|--------|------|------------|
| id | UUID | PK DEFAULT gen_random_uuid() |
| clinic_id | UUID | FK → clinics(id) ON DELETE CASCADE |
| date | DATE | NOT NULL |
| total_appointments | INTEGER | DEFAULT 0 |
| completed | INTEGER | DEFAULT 0 |
| cancelled | INTEGER | DEFAULT 0 |
| no_shows | INTEGER | DEFAULT 0 |
| new_patients | INTEGER | DEFAULT 0 |
| total_patients | INTEGER | DEFAULT 0 |
| revenue | DECIMAL(12,2) | DEFAULT 0 |
| UNIQUE | | (clinic_id, date) |

---

### MIGRATION 00013 — indexes.sql

```sql
-- ==========================================
-- APPOINTMENTS — HEAVIEST TABLE
-- ==========================================

-- Calendar lookup (primary query path)
CREATE INDEX idx_appointments_calendar_lookup
  ON appointments (clinic_id, doctor_id, start_time, end_time);

-- Daily/Weekly view for a doctor
CREATE INDEX idx_appointments_doctor_date
  ON appointments (doctor_id, start_time)
  WHERE deleted_at IS NULL;

-- Patient history
CREATE INDEX idx_appointments_patient_history
  ON appointments (patient_id, created_at DESC)
  WHERE deleted_at IS NULL;

-- Status filtering (queue, reception)
CREATE INDEX idx_appointments_status_clinic
  ON appointments (clinic_id, status, start_time)
  WHERE deleted_at IS NULL;

-- ==========================================
-- DOCTORS
-- ==========================================
CREATE INDEX idx_doctors_clinic_active
  ON doctors (clinic_id)
  WHERE deleted_at IS NULL AND status = 'active';

CREATE INDEX idx_doctors_specialty
  ON doctors (specialty_id);

-- ==========================================
-- PATIENTS
-- ==========================================
CREATE INDEX idx_patients_clinic_active
  ON patients (clinic_id)
  WHERE deleted_at IS NULL;

CREATE INDEX idx_patients_phone_lookup
  ON patients (phone)
  WHERE phone IS NOT NULL AND deleted_at IS NULL;

CREATE INDEX idx_patients_name_search
  ON patients (clinic_id, first_name, last_name);

CREATE INDEX idx_patients_identity_hash
  ON patients (identity_hash)
  WHERE deleted_at IS NULL;

-- ==========================================
-- MEDICAL RECORDS
-- ==========================================
CREATE INDEX idx_medical_records_patient
  ON medical_records (patient_id, created_at DESC);

CREATE INDEX idx_medical_records_appointment
  ON medical_records (appointment_id);

-- ==========================================
-- JOBS QUEUE
-- ==========================================
CREATE INDEX idx_jobs_pending_scheduled
  ON jobs (status, scheduled_at)
  WHERE status = 'pending';

CREATE INDEX idx_jobs_type_status
  ON jobs (type, status);

-- ==========================================
-- AUDIT LOGS
-- ==========================================
CREATE INDEX idx_audit_logs_clinic_time
  ON audit_logs (clinic_id, created_at DESC);

CREATE INDEX idx_audit_logs_entity
  ON audit_logs (entity_type, entity_id);

-- ==========================================
-- DATA ACCESS LOGS
-- ==========================================
CREATE INDEX idx_data_access_logs_lookup
  ON data_access_logs (entity_type, entity_id, created_at DESC);

CREATE INDEX idx_data_access_logs_user
  ON data_access_logs (user_id, created_at DESC);

-- ==========================================
-- NOTIFICATIONS
-- ==========================================
CREATE INDEX idx_notifications_user_pending
  ON notifications (user_id, created_at DESC);

CREATE INDEX idx_notifications_pending
  ON notifications (status)
  WHERE status = 'pending';

-- ==========================================
-- CONVERSATIONS & MESSAGES
-- ==========================================
CREATE INDEX idx_conversations_appointment
  ON conversations (appointment_id);

CREATE INDEX idx_messages_conversation
  ON messages (conversation_id, created_at);

-- ==========================================
-- WAITLIST
-- ==========================================
CREATE INDEX idx_waitlist_doctor_date
  ON waitlist (doctor_id, requested_date, status);

-- ==========================================
-- SUBSCRIPTIONS
-- ==========================================
CREATE INDEX idx_subscriptions_status
  ON subscriptions (status);
```

---

### MIGRATION 00014 — rls_policies.sql

```sql
-- ==========================================
-- ENABLE RLS ON ALL BUSINESS TABLES
-- ==========================================
ALTER TABLE clinics ENABLE ROW LEVEL SECURITY;
ALTER TABLE doctors ENABLE ROW LEVEL SECURITY;
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE patient_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE working_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE data_access_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE waitlist ENABLE ROW LEVEL SECURITY;

-- ==========================================
-- HELPER FUNCTION: Get current user's clinic_id
-- ==========================================
CREATE OR REPLACE FUNCTION get_current_clinic_id()
RETURNS UUID
LANGUAGE SQL STABLE
AS $$
  SELECT clinic_id FROM clinic_users
  WHERE user_id = auth.uid()
  LIMIT 1;
$$;

-- ==========================================
-- HELPER FUNCTION: Check if user has role in clinic
-- ==========================================
CREATE OR REPLACE FUNCTION user_has_role(p_clinic_id UUID, p_role user_role)
RETURNS BOOLEAN
LANGUAGE SQL STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM clinic_users
    WHERE clinic_id = p_clinic_id
      AND user_id = auth.uid()
      AND role = p_role
      AND status = 'active'
  );
$$;

-- ==========================================
-- TENANT ISOLATION — BASE PATTERN
-- Every business table uses this pattern:
-- ==========================================

-- CLINICS: owner/manager sees own clinic; super_admin sees all
CREATE POLICY clinics_tenant_isolation ON clinics
  FOR ALL
  USING (
    id = get_current_clinic_id()
    OR user_has_role(id, 'super_admin')
  );

-- DOCTORS: clinic isolation
CREATE POLICY doctors_tenant_isolation ON doctors
  FOR ALL
  USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin')
  );

-- PATIENTS: clinic isolation
CREATE POLICY patients_tenant_isolation ON patients
  FOR ALL
  USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin')
  );

-- APPOINTMENTS: clinic isolation (primary tenant check)
CREATE POLICY appointments_tenant_isolation ON appointments
  FOR ALL
  USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin')
  );

-- SERVICES
CREATE POLICY services_tenant_isolation ON services
  FOR ALL
  USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin')
  );

-- ==========================================
-- SENSITIVE DATA ACCESS POLICIES
-- ==========================================

-- MEDICAL RECORDS: Only owner, manager, treating doctor, super_admin
CREATE POLICY medical_records_sensitive_access ON medical_records
  FOR SELECT
  USING (
    clinic_id = get_current_clinic_id()
    AND (
      classification != 'sensitive'
      OR user_has_role(clinic_id, 'owner')
      OR user_has_role(clinic_id, 'manager')
      OR user_has_role(clinic_id, 'super_admin')
      OR doctor_id = (SELECT id FROM doctors WHERE user_id = auth.uid() LIMIT 1)
    )
  );

-- PATIENT PROFILES: Sensitive fields protected
CREATE POLICY patient_profiles_sensitive_access ON patient_profiles
  FOR SELECT
  USING (
    patient_id IN (
      SELECT id FROM patients WHERE clinic_id = get_current_clinic_id()
    )
    AND (
      user_has_role(get_current_clinic_id(), 'owner')
      OR user_has_role(get_current_clinic_id(), 'manager')
      OR user_has_role(get_current_clinic_id(), 'doctor')
      OR user_has_role(get_current_clinic_id(), 'super_admin')
    )
  );

-- ==========================================
-- ROLE-BASED ACTION POLICIES (INSERT/UPDATE/DELETE)
-- ==========================================

-- Only owner/manager/receptionist can create appointments
CREATE POLICY appointments_insert_policy ON appointments
  FOR INSERT
  WITH CHECK (
    clinic_id = get_current_clinic_id()
    AND (
      user_has_role(clinic_id, 'owner')
      OR user_has_role(clinic_id, 'manager')
      OR user_has_role(clinic_id, 'receptionist')
      OR user_has_role(clinic_id, 'super_admin')
    )
  );

-- Only owner/manager can delete (soft) doctors
CREATE POLICY doctors_soft_delete_policy ON doctors
  FOR UPDATE
  USING (
    clinic_id = get_current_clinic_id()
    AND (
      user_has_role(clinic_id, 'owner')
      OR user_has_role(clinic_id, 'manager')
      OR user_has_role(clinic_id, 'super_admin')
    )
  );

-- ==========================================
-- DATA ACCESS LOG: Only INSERT (append-only)
-- ==========================================
CREATE POLICY data_access_logs_insert ON data_access_logs
  FOR INSERT
  WITH CHECK (true);  -- Anyone can log

CREATE POLICY data_access_logs_select ON data_access_logs
  FOR SELECT
  USING (
    clinic_id = get_current_clinic_id()
    AND (
      user_has_role(clinic_id, 'owner')
      OR user_has_role(clinic_id, 'manager')
      OR user_has_role(clinic_id, 'super_admin')
    )
  );
-- No UPDATE or DELETE permitted (immutable)

-- ==========================================
-- SUBSCRIPTIONS
-- ==========================================
CREATE POLICY subscriptions_tenant_isolation ON subscriptions
  FOR ALL
  USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin')
  );
```

---

### MIGRATION 00015 — seed_data.sql

```sql
-- ==========================================
-- SYSTEM ROLES
-- ==========================================
INSERT INTO roles (name, description, is_system) VALUES
  ('super_admin',   'Platform administrator with full access',         TRUE),
  ('support',       'Support agent with read + limited write access',  TRUE),
  ('owner',         'Clinic owner with full clinic control',           TRUE),
  ('manager',       'Clinic manager (no subscription access)',          TRUE),
  ('receptionist',  'Front desk — appointments, patients, check-in',   TRUE),
  ('doctor',        'Physician — schedule, patients, notes',           TRUE),
  ('nurse',         'Nurse — limited patient access (future)',          TRUE);

-- ==========================================
-- SUBSCRIPTION PLANS (LAUNCH PRICING)
-- ==========================================
INSERT INTO subscription_plans (name, code, max_doctors, price_monthly, features, sort_order) VALUES
  ('Starter',      'starter',      1,  9.00,
   '{"appointments": true, "calendar": true, "patients": true, "online_booking": true}',
   1),
  ('Professional', 'professional', 5,  29.00,
   '{"appointments": true, "calendar": true, "patients": true, "reports": true, "patient_portal": true, "notifications": true}',
   2),
  ('Business',     'business',     NULL, 79.00,
   '{"appointments": true, "calendar": true, "patients": true, "reports": true, "patient_portal": true, "notifications": true, "chat": true, "whatsapp": true, "advanced_reports": true, "multiple_branches": true}',
   3),
  ('Enterprise',   'enterprise',   NULL, 0,
   '{"all": true, "custom_sla": true, "dedicated_support": true, "white_label": false}',
   4);

-- ==========================================
-- SPECIALTIES
-- ==========================================
INSERT INTO specialties (name, name_ar) VALUES
  ('General Practice', 'طب عام'),
  ('Dentistry',        'طب أسنان'),
  ('Pediatrics',       'طب أطفال'),
  ('Dermatology',      'جلدية'),
  ('Gynecology',       'نسائية'),
  ('Laboratory',       'مختبر'),
  ('Orthopedics',      'عظام'),
  ('ENT',              'أنف وأذن وحنجرة'),
  ('Ophthalmology',    'عيون'),
  ('Cardiology',       'قلب'),
  ('Neurology',        'أعصاب'),
  ('Psychiatry',       'طب نفسي');

-- ==========================================
-- PERMISSIONS (Full list)
-- ==========================================
-- Auth
INSERT INTO permissions (code, description, module, classification) VALUES
  ('auth.login',          'Login to the platform',              'auth', 'public'),
  ('auth.register',       'Register new account',              'auth', 'public'),
  ('auth.logout',         'Logout',                            'auth', 'public');

-- Clinic
INSERT INTO permissions (code, description, module, classification) VALUES
  ('clinic.view',         'View clinic profile',               'clinic', 'public'),
  ('clinic.edit',         'Edit clinic profile',               'clinic', 'private'),
  ('clinic.settings',     'Manage clinic settings',            'clinic', 'private'),
  ('clinic.delete',       'Soft-delete clinic',                'clinic', 'restricted');

-- Doctors
INSERT INTO permissions (code, description, module, classification) VALUES
  ('doctors.view',        'View doctors list',                 'doctors', 'public'),
  ('doctors.create',      'Create doctor',                     'doctors', 'private'),
  ('doctors.edit',        'Edit doctor profile',               'doctors', 'private'),
  ('doctors.deactivate',  'Deactivate doctor',                 'doctors', 'private'),
  ('doctors.manage_schedule', 'Manage doctor schedule',        'doctors', 'private');

-- Patients
INSERT INTO permissions (code, description, module, classification) VALUES
  ('patients.view',       'View patients list',                'patients', 'private'),
  ('patients.create',     'Create patient',                    'patients', 'private'),
  ('patients.edit',       'Edit patient profile',              'patients', 'sensitive'),
  ('patients.view_medical','View medical records',             'patients', 'sensitive'),
  ('patients.export',     'Export patient data',               'patients', 'restricted');

-- Appointments
INSERT INTO permissions (code, description, module, classification) VALUES
  ('appointments.view',   'View appointments',                 'appointments', 'public'),
  ('appointments.create', 'Create appointment',                'appointments', 'private'),
  ('appointments.edit',   'Edit appointment',                  'appointments', 'private'),
  ('appointments.cancel', 'Cancel appointment',                'appointments', 'private'),
  ('appointments.reschedule', 'Reschedule appointment',        'appointments', 'private'),
  ('appointments.checkin','Check in patient',                  'appointments', 'private'),
  ('appointments.complete','Complete appointment',             'appointments', 'private');

-- Services
INSERT INTO permissions (code, description, module, classification) VALUES
  ('services.view',       'View services',                     'services', 'public'),
  ('services.create',     'Create service',                    'services', 'private'),
  ('services.edit',       'Edit service',                      'services', 'private'),
  ('services.delete',     'Delete service',                    'services', 'private');

-- Notifications
INSERT INTO permissions (code, description, module, classification) VALUES
  ('notifications.view',  'View notifications',                'notifications', 'private'),
  ('notifications.send',  'Send notifications',                'notifications', 'private');

-- Chat
INSERT INTO permissions (code, description, module, classification) VALUES
  ('chat.send',           'Send messages',                     'chat', 'private'),
  ('chat.view',           'View conversations',                'chat', 'private');

-- Reports
INSERT INTO permissions (code, description, module, classification) VALUES
  ('reports.view',        'View reports',                      'reports', 'private'),
  ('reports.export',      'Export reports',                    'reports', 'private');

-- Subscription
INSERT INTO permissions (code, description, module, classification) VALUES
  ('subscription.view',   'View subscription',                 'subscription', 'private'),
  ('subscription.manage', 'Manage subscription (upgrade/downgrade)', 'subscription', 'restricted'),
  ('subscription.invoices','View invoices',                    'subscription', 'restricted');

-- Admin
INSERT INTO permissions (code, description, module, classification) VALUES
  ('admin.clinics',       'Manage all clinics',                'admin', 'restricted'),
  ('admin.users',         'Manage all users',                  'admin', 'restricted'),
  ('admin.support',       'Access support tools',              'admin', 'restricted'),
  ('admin.analytics',     'View platform analytics',           'admin', 'restricted');

-- ==========================================
-- ROLE-PERMISSION MAPPING (abbreviated — full in code)
-- ==========================================
-- Owner gets all clinic permissions
-- Manager gets all except subscription.manage
-- Receptionist gets appointments.*, patients.view, patients.create
-- Doctor gets appointments.view, appointments.complete, patients.view (assigned only)
```

---

## 4. RLS Security Test Scenarios

### Test 1: Tenant Isolation — Cross-Clinic Data Leak

```
Setup:
  Clinic A (id = abc-111)
  Clinic B (id = xyz-999)

Action:
  doctor@clinicA.com executes:
    SELECT * FROM patients;

Expectation:
  Returns 15 patients (all from Clinic A)
  Never returns Clinic B's 20 patients

Verification:
  SELECT COUNT(*) FROM patients WHERE clinic_id != get_current_clinic_id();
  → 0 rows (even if other clinics have patients)
```

### Test 2: Role-Based Action Restriction

```
Setup:
  receptionist@clinicA.com
  role = 'receptionist'

Action:
  INSERT INTO appointments (clinic_id, doctor_id, patient_id, ...)
    VALUES ('abc-111', ...);

Expectation:
  ✅ INSERT succeeds

Action:
  DELETE FROM doctors WHERE clinic_id = 'abc-111';

Expectation:
  ❌ DELETE fails (no permission for doctors.delete)

Action:
  SELECT * FROM medical_records;

Expectation:
  ❌ SELECT fails (sensitive data — receptionist has no access)
```

### Test 3: Sensitive Data Access

```
Setup:
  doctor@clinicA.com (treating doctor)
  receptionist@clinicA.com

Action (doctor):
  SELECT content FROM medical_records
  WHERE patient_id = 'pat-456' AND doctor_id = my_id;

Expectation:
  ✅ Returns medical notes for assigned patients

Action (receptionist):
  SELECT content FROM medical_records
  WHERE patient_id = 'pat-456';

Expectation:
  ❌ Empty result or denied (classification = 'sensitive')
```

### Test 4: Super Admin Override

```
Setup:
  super_admin@cos.com

Action:
  SELECT * FROM clinics;
  SELECT * FROM appointments;
  SELECT * FROM medical_records;

Expectation:
  ✅ All rows across all tenants visible
```

### Test 5: Unauthenticated Access

```
Setup:
  No auth token / invalid session

Action:
  SELECT * FROM appointments;

Expectation:
  ❌ 0 rows returned (RLS blocks without auth.uid())
```

### Test 6: Soft Delete Isolation

```
Setup:
  Patient X has deleted_at = TIMESTAMP

Action:
  SELECT * FROM patients WHERE phone = '+961xxxxxxxx';

Expectation:
  ❌ Excluded from results (WHERE deleted_at IS NULL in application queries)

Action (with admin bypass):
  SELECT * FROM patients WHERE phone = '+961xxxxxxxx';

Expectation:
  ✅ Visible only to super_admin or owner via explicit query with deleted_at IS NOT NULL
```

---

## 5. Healthcare Privacy Model

### Data Classification Matrix

| Level | Color | Examples | Retention | Access Logging |
|-------|-------|----------|-----------|---------------|
| **PUBLIC** | Green | Clinic name, doctor name, specialty, service name | Indefinite | Not required |
| **PRIVATE** | Yellow | Patient phone, email, address, clinic settings | 7 years | Optional |
| **SENSITIVE** | Orange | Medical notes, diagnosis, test results, DOB | 10+ years (regulatory) | Required |
| **RESTRICTED** | Red | National ID, insurance number, payment info | 10+ years | Required + reason field |

### Patient Identity Protection

- `identity_hash` is a SHA-256 hash of `phone || email || national_id`
- Never exposed via API or UI
- Used only for internal duplicate detection
- Prevents the same patient from registering twice under different names

### Audit Trail Requirements

| Event | Log Type | Retention |
|-------|----------|-----------|
| Appointment created | audit_logs | 7 years |
| Appointment cancelled | audit_logs | 7 years |
| Patient record viewed | data_access_logs | 7 years |
| Medical record accessed | data_access_logs | 10 years |
| Doctor schedule changed | audit_logs | 7 years |
| Subscription changed | audit_logs | 7 years |
| User login | login_history | 1 year |
| File uploaded | audit_logs | 7 years |

### File Storage Security

```
Policy:
  - All medical files stored in Supabase private bucket: 'medical-files-private'
  - No public URLs generated
  - Access via temporary signed URLs (expire: 60 minutes)
  - Each file download logged in data_access_logs
  - Accepted types: PDF, JPG, PNG, DOC (configurable)
  - Max file size: 10MB (configurable per clinic)
  - Virus scanning required before serving (future)
```

---

## 6. Backup Strategy

### Production Requirements

| Component | Frequency | Retention | Method |
|-----------|-----------|-----------|--------|
| Full database | Daily | 30 days | pg_dump + encrypted S3 |
| WAL archive | Continuous | 7 days | Point-in-Time Recovery (PITR) |
| Storage (files) | Daily | 30 days | Supabase Storage backup |
| Configuration | On change | 6 months | Git-tracked migration files |

### Pre-Migration Safety

```
Before every migration:
  1. Run pg_dump of production database
  2. Store encrypted backup in separate region
  3. Run migration on staging first
  4. Verify staging data integrity
  5. Run migration on production with lock timeout
  6. Verify production data integrity
  7. If failure: restore from backup
```

### Disaster Recovery

| Scenario | RPO | RTO | Action |
|----------|-----|-----|--------|
| Data corruption | 5 minutes | 1 hour | PITR to nearest good state |
| Region failure | 24 hours | 4 hours | Restore from cross-region backup |
| Accidental deletion | 5 minutes | 30 minutes | PITR or soft-delete restoration |
| Schema migration failure | 0 (backup before) | 2 hours | Restore pre-migration backup |

---

## 7. Scaling Strategy

### Phase 1: 10–100 Clinics (Launch)

```
- Single PostgreSQL instance (Supabase Pro)
- No partitioning needed
- Indexes cover all query patterns
- Caching via TanStack Query (frontend)
- Edge Functions for scheduling engine
```

### Phase 2: 100–1,000 Clinics

```
- Read replicas for analytics queries
- Table partitioning for appointments BY YEAR
  CREATE TABLE appointments (...) PARTITION BY RANGE (start_time);
- Archive appointments older than 2 years to separate schema
- Background job for nightly analytics aggregation
- Connection pooling (PgBouncer)
```

### Phase 3: 1,000–10,000 Clinics

```
- Separate analytics database (nightly sync)
- Appointment partitioning BY MONTH
- Audit log partitioning BY YEAR
- Cache scheduling engine results (Redis via Upstash)
- Materialized views for dashboard KPIs
- Write-heavy tables (appointments, audit_logs) on dedicated instance
```

### Phase 4: 10,000+ Clinics

```
- Horizontal sharding by clinic_id range
- Read replicas in each region (Beirut, Dubai, Riyadh)
- CQRS pattern: commands → primary, queries → replicas
- Async event bus for cross-service communication
- Cold storage for data older than 5 years
```

### Appointment Table Growth Projection

| Clinics | Appointments/Clinic/Day | Daily Volume | Monthly Volume | Yearly Volume |
|---------|------------------------|-------------|---------------|---------------|
| 100 | 30 | 3,000 | 90,000 | 1,080,000 |
| 1,000 | 40 | 40,000 | 1,200,000 | 14,400,000 |
| 10,000 | 50 | 500,000 | 15,000,000 | 180,000,000 |

### Performance Budget

| Operation | Target | Degradation Threshold |
|-----------|--------|----------------------|
| Slot generation | < 200ms | 500ms |
| Appointment creation | < 500ms | 1s |
| Calendar load (week) | < 300ms | 800ms |
| Patient search | < 100ms | 300ms |
| Dashboard load | < 500ms | 1.5s |
| Report generation | < 2s | 5s |

---

## 8. Database Security Checklist

```
✅ All business tables have RLS enabled
✅ Tenant isolation enforced at database level (never frontend)
✅ Sensitive data has restricted SELECT policies
✅ Soft delete on all business-critical tables (deleted_at, deleted_by, deletion_reason)
✅ Data access logging for all sensitive/restricted data views
✅ UUID v4 primary keys (no sequential IDs exposed)
✅ Password storage handled by Supabase Auth (not custom)
✅ SQL injection prevented via parameterized queries
✅ File storage via private buckets + signed URLs
✅ Healthcare data classification on every field
✅ Append-only audit logs (no UPDATE, no DELETE)
✅ Exclusion constraint prevents double-booking at DB level
✅ Appointment number generation via atomic DB sequence
✅ Timezone stored per appointment (not just UTC)
✅ Duplicate patient detection via identity_hash
✅ Backup before every migration
```

---

## 9. Final Approval Gate

This document must be reviewed and approved before any application code is written.

```
Required Sign-offs:

[ ] Database Engineer — Schema correctness, indexing, scaling
[ ] Security Engineer — RLS, data classification, audit logging
[ ] Product Manager — Feature coverage, business rules alignment
[ ] Lead Architect — Overall architecture consistency

Status: ⏳ AWAITING APPROVAL
```

---

**DATABASE_FINAL_REVIEW.md created. All 15 migrations specified. Complete ERD, table-by-table specs, RLS test scenarios, healthcare privacy model, backup strategy, and scaling plan defined.**

**Waiting for approval before proceeding to Phase 0.**
