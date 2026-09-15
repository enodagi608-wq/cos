# COS — Clinic Operating System

## Technical Implementation Plan (v2.0 — Post-Review)

---

## 1. Repository Structure

```
cos/
├── .github/
│   └── workflows/
│       ├── ci.yml
│       └── deploy.yml
├── apps/
│   ├── marketing/                     # Public website (landing, features, pricing, blog)
│   │   ├── public/
│   │   │   └── locales/              # i18n JSON (ar, en)
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── page.tsx
│   │   │   │   ├── features/
│   │   │   │   ├── pricing/
│   │   │   │   ├── about/
│   │   │   │   ├── contact/
│   │   │   │   ├── faq/
│   │   │   │   └── blog/
│   │   │   └── components/
│   │   ├── tailwind.config.ts
│   │   ├── next.config.ts
│   │   └── package.json
│   ├── web/                           # Main COS application (dashboard, reception, doctor, patient)
│   │   ├── public/
│   │   │   └── locales/
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── (auth)/
│   │   │   │   │   ├── login/
│   │   │   │   │   ├── register/
│   │   │   │   │   ├── forgot-password/
│   │   │   │   │   └── reset-password/
│   │   │   │   ├── (onboarding)/       # Setup wizard
│   │   │   │   │   ├── clinic-info/
│   │   │   │   │   ├── working-hours/
│   │   │   │   │   ├── add-doctors/
│   │   │   │   │   ├── add-services/
│   │   │   │   │   ├── invite-staff/
│   │   │   │   │   └── ready/
│   │   │   │   ├── (dashboard)/
│   │   │   │   │   ├── layout.tsx
│   │   │   │   │   ├── dashboard/
│   │   │   │   │   ├── appointments/
│   │   │   │   │   ├── calendar/
│   │   │   │   │   ├── doctors/
│   │   │   │   │   ├── patients/
│   │   │   │   │   ├── services/
│   │   │   │   │   ├── reception/
│   │   │   │   │   ├── reports/
│   │   │   │   │   ├── settings/
│   │   │   │   │   └── subscription/
│   │   │   │   ├── (patient-portal)/
│   │   │   │   │   ├── booking/
│   │   │   │   │   └── account/
│   │   │   │   └── (demo)/             # Demo mode — explore with fake data
│   │   │   │       └── explore/
│   │   │   ├── components/
│   │   │   │   ├── ui/               # Design system primitives
│   │   │   │   ├── layout/
│   │   │   │   ├── dashboard/
│   │   │   │   ├── appointments/
│   │   │   │   ├── doctors/
│   │   │   │   ├── patients/
│   │   │   │   ├── reception/
│   │   │   │   ├── chat/
│   │   │   │   ├── onboarding/
│   │   │   │   └── shared/
│   │   │   ├── hooks/
│   │   │   ├── lib/
│   │   │   │   ├── supabase/
│   │   │   │   ├── scheduling/
│   │   │   │   │   ├── engine.ts
│   │   │   │   │   ├── validators.ts
│   │   │   │   │   └── types.ts
│   │   │   │   ├── permissions/
│   │   │   │   ├── i18n/
│   │   │   │   ├── api/
│   │   │   │   ├── data-classification/  # Healthcare data classification labels
│   │   │   │   │   ├── types.ts
│   │   │   │   │   └── constants.ts
│   │   │   │   └── utils/
│   │   │   ├── providers/
│   │   │   └── middleware.ts
│   │   ├── __tests__/
│   │   └── package.json
│   └── admin/                         # SaaS Admin Panel (super admin)
│       ├── src/
│       │   ├── app/
│       │   │   ├── login/
│       │   │   ├── clinics/
│       │   │   ├── subscriptions/
│       │   │   ├── users/
│       │   │   ├── support/
│       │   │   ├── analytics/
│       │   │   └── settings/
│       │   └── components/
│       └── package.json
├── packages/
│   ├── shared/                        # Shared types, validators, constants
│   │   ├── src/
│   │   │   ├── types/
│   │   │   ├── validators/
│   │   │   ├── constants/
│   │   │   │   ├── permissions.ts
│   │   │   │   └── data-classification.ts
│   │   │   └── index.ts
│   │   └── package.json
│   ├── communication/                 # Communication provider abstraction
│   │   ├── src/
│   │   │   ├── providers/
│   │   │   │   ├── whatsapp/
│   │   │   │   │   ├── interface.ts
│   │   │   │   │   ├── meta.ts
│   │   │   │   │   ├── twilio.ts
│   │   │   │   │   └── 360dialog.ts
│   │   │   │   ├── email/
│   │   │   │   │   ├── interface.ts
│   │   │   │   │   └── resend.ts
│   │   │   │   └── sms/
│   │   │   │       ├── interface.ts
│   │   │   │       └── twilio.ts
│   │   │   ├── index.ts
│   │   │   └── types.ts
│   │   └── package.json
│   ├── ai/                            # AI foundation (future — prepared now)
│   │   ├── src/
│   │   │   ├── types.ts
│   │   │   ├── prompts.ts
│   │   │   └── index.ts
│   │   └── package.json
│   └── jobs/                          # Background job system
│       ├── src/
│       │   ├── queue.ts
│       │   ├── handlers/
│       │   │   ├── reminder.ts
│       │   │   ├── notification.ts
│       │   │   ├── analytics.ts
│       │   │   └── cleanup.ts
│       │   ├── types.ts
│       │   └── index.ts
│       └── package.json
├── supabase/
│   ├── migrations/
│   │   ├── 00001_base_schema.sql
│   │   ├── 00002_rls_policies.sql
│   │   ├── 00003_seed_data.sql
│   │   └── 00004_indexes.sql
│   ├── functions/
│   │   ├── _shared/
│   │   ├── scheduling-engine/
│   │   ├── send-notification/
│   │   ├── process-job/
│   │   └── webhooks/
│   │       └── stripe/
│   ├── seed.sql
│   └── config.toml
├── .env.example
├── .gitignore
├── .prettierrc
├── .eslintrc.js
├── AGENTS.md
├── README.md
└── package.json
```

---

## 2. Database Schema & Migration Plan

### Layer 1: Foundation — Auth, Orgs, Users (Migration 00001)

```sql
-- ENUMS
CREATE TYPE clinic_status AS ENUM ('trial', 'active', 'suspended', 'expired');
CREATE TYPE user_role AS ENUM ('super_admin', 'support', 'owner', 'manager', 'receptionist', 'doctor', 'nurse');
CREATE TYPE appointment_status AS ENUM ('draft', 'pending', 'confirmed', 'checked_in', 'waiting', 'in_progress', 'completed', 'cancelled', 'no_show', 'rescheduled');
CREATE TYPE notification_channel AS ENUM ('email', 'sms', 'whatsapp', 'push');
CREATE TYPE notification_status AS ENUM ('pending', 'sent', 'delivered', 'failed');
CREATE TYPE message_type AS ENUM ('text', 'image', 'file', 'voice');
CREATE TYPE subscription_status AS ENUM ('trial', 'active', 'expired', 'cancelled');
CREATE TYPE data_classification AS ENUM ('public', 'private', 'sensitive', 'restricted');
CREATE TYPE job_status AS ENUM ('pending', 'processing', 'completed', 'failed');

-- ORGANIZATIONS (multi-clinic groups — e.g., "Al Noor Medical Group")
CREATE TABLE organizations (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL,
  slug          TEXT UNIQUE NOT NULL,
  logo_url      TEXT,
  email         TEXT,
  phone         TEXT,
  country       TEXT,
  status        TEXT DEFAULT 'active',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at    TIMESTAMPTZ
);

-- CLINICS
CREATE TABLE clinics (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id   UUID REFERENCES organizations(id) ON DELETE SET NULL,
  name              TEXT NOT NULL,
  slug              TEXT UNIQUE NOT NULL,
  logo_url          TEXT,
  email             TEXT,
  phone             TEXT,
  country           TEXT,
  city              TEXT,
  address           TEXT,
  timezone          TEXT NOT NULL DEFAULT 'Asia/Beirut',
  currency          TEXT DEFAULT 'USD',
  language          TEXT DEFAULT 'ar',
  status            clinic_status NOT NULL DEFAULT 'trial',
  is_demo           BOOLEAN DEFAULT FALSE,       -- Demo mode flag
  setup_completion  INTEGER DEFAULT 0 CHECK (setup_completion BETWEEN 0 AND 100),
  slot_interval_minutes INTEGER DEFAULT 15,      -- Clinic-level slot interval
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at        TIMESTAMPTZ
);

-- USERS
CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_uid      UUID UNIQUE,
  email         TEXT UNIQUE NOT NULL,
  phone         TEXT,
  display_name  TEXT NOT NULL,
  avatar        TEXT,
  status        TEXT DEFAULT 'active',
  last_login    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- CLINIC-USERS (membership)
CREATE TABLE clinic_users (
  clinic_id     UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role          user_role NOT NULL,
  is_owner      BOOLEAN DEFAULT FALSE,
  status        TEXT DEFAULT 'active',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (clinic_id, user_id)
);

-- ROLES
CREATE TABLE roles (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT UNIQUE NOT NULL,
  description   TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- PERMISSIONS
CREATE TABLE permissions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code          TEXT UNIQUE NOT NULL,
  description   TEXT,
  module        TEXT NOT NULL,
  classification data_classification DEFAULT 'public',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ROLE-PERMISSIONS
CREATE TABLE role_permissions (
  role_id       UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);
```

### Layer 2: Medical Domain — Doctors, Services, Patients (Migration 00002)

```sql
-- SPECIALTIES
CREATE TABLE specialties (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL,
  name_ar       TEXT,
  description   TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- DOCTORS
CREATE TABLE doctors (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id               UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  user_id                 UUID REFERENCES users(id) ON DELETE SET NULL,
  specialty_id            UUID REFERENCES specialties(id),
  license_number          TEXT,
  bio                     TEXT,
  status                  TEXT DEFAULT 'active',
  color                   TEXT DEFAULT '#2563EB',
  max_daily_appointments  INTEGER DEFAULT 25,
  before_buffer_minutes   INTEGER DEFAULT 0,     -- Per-doctor before buffer
  after_buffer_minutes    INTEGER DEFAULT 0,      -- Per-doctor after buffer
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at              TIMESTAMPTZ
);

-- DOCTOR WORKING HOURS
CREATE TABLE doctor_working_hours (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id     UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  day_of_week   INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time    TIME NOT NULL,
  end_time      TIME NOT NULL,
  is_active     BOOLEAN DEFAULT TRUE,
  UNIQUE (doctor_id, day_of_week)
);

-- DOCTOR BREAKS
CREATE TABLE doctor_breaks (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id     UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  day_of_week   INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time    TIME NOT NULL,
  end_time      TIME NOT NULL,
  reason        TEXT,
  UNIQUE (doctor_id, day_of_week, start_time)
);

-- DOCTOR HOLIDAYS
CREATE TABLE doctor_holidays (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id     UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  start_date    DATE NOT NULL,
  end_date      DATE NOT NULL,
  reason        TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);

-- SERVICE CATEGORIES
CREATE TABLE service_categories (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id     UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  name_ar       TEXT,
  color         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- SERVICES
CREATE TABLE services (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id           UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  category_id         UUID REFERENCES service_categories(id),
  name                TEXT NOT NULL,
  name_ar             TEXT,
  description         TEXT,
  duration_minutes    INTEGER NOT NULL CHECK (duration_minutes BETWEEN 5 AND 480),
  preparation_minutes INTEGER NOT NULL DEFAULT 0,
  cleaning_minutes    INTEGER NOT NULL DEFAULT 0,
  before_buffer       INTEGER DEFAULT 0,         -- Service-level before buffer
  after_buffer        INTEGER DEFAULT 0,          -- Service-level after buffer
  color               TEXT DEFAULT '#10B981',
  price               DECIMAL(10,2),
  active              BOOLEAN DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at          TIMESTAMPTZ
);

-- DOCTOR-SERVICES
CREATE TABLE doctor_services (
  doctor_id        UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  service_id       UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  price_override   DECIMAL(10,2),
  before_buffer_override INTEGER,                -- Per-doctor-per-service override
  after_buffer_override  INTEGER,
  PRIMARY KEY (doctor_id, service_id)
);

-- PATIENTS
CREATE TABLE patients (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id       UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  first_name      TEXT NOT NULL,
  last_name       TEXT NOT NULL,
  phone           TEXT,
  email           TEXT,
  gender          TEXT,
  date_of_birth   DATE,
  national_id     TEXT,
  notes           TEXT,                           -- Classification: sensitive
  status          TEXT DEFAULT 'active',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ
);

-- PATIENT PROFILES (future medical data — structure reserved now)
CREATE TABLE patient_profiles (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id      UUID UNIQUE NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  blood_type      TEXT,
  allergies       TEXT[],                         -- Classification: sensitive
  chronic_conditions TEXT[],                      -- Classification: sensitive
  emergency_contact_name TEXT,
  emergency_contact_phone TEXT,
  insurance_provider TEXT,
  insurance_number TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- MEDICAL RECORDS (future — structure reserved)
CREATE TABLE medical_records (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id       UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  doctor_id       UUID REFERENCES doctors(id),
  appointment_id  UUID REFERENCES appointments(id),
  record_type     TEXT NOT NULL,                  -- 'note', 'diagnosis', 'prescription', 'lab_result'
  title           TEXT NOT NULL,
  content         TEXT,                           -- Classification: sensitive
  classification  data_classification DEFAULT 'sensitive',
  created_by      UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ATTACHMENTS (files linked to patients, records, appointments)
CREATE TABLE attachments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id       UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id      UUID REFERENCES patients(id) ON DELETE CASCADE,
  medical_record_id UUID REFERENCES medical_records(id) ON DELETE CASCADE,
  appointment_id  UUID REFERENCES appointments(id) ON DELETE SET NULL,
  file_url        TEXT NOT NULL,
  file_type       TEXT NOT NULL,
  file_size       INTEGER,
  classification  data_classification DEFAULT 'sensitive',
  uploaded_by     UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- PATIENT TAGS
CREATE TABLE patient_tags (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id     UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  color         TEXT,
  UNIQUE (clinic_id, name)
);

CREATE TABLE patient_patient_tags (
  patient_id    UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  tag_id        UUID NOT NULL REFERENCES patient_tags(id) ON DELETE CASCADE,
  PRIMARY KEY (patient_id, tag_id)
);
```

### Layer 3: Scheduling Domain — The Heart (Migration 00003)

```sql
-- WORKING HOURS (clinic defaults)
CREATE TABLE working_hours (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id     UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  day_of_week   INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time    TIME NOT NULL,
  end_time      TIME NOT NULL,
  is_active     BOOLEAN DEFAULT TRUE,
  UNIQUE (clinic_id, day_of_week)
);

-- HOLIDAYS (clinic-level)
CREATE TABLE holidays (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id     UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  date          DATE NOT NULL,
  is_recurring  BOOLEAN DEFAULT FALSE,
  UNIQUE (clinic_id, date)
);

-- APPOINTMENTS
CREATE TABLE appointments (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_number TEXT UNIQUE NOT NULL,
  clinic_id         UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  doctor_id         UUID NOT NULL REFERENCES doctors(id),
  patient_id        UUID NOT NULL REFERENCES patients(id),
  service_id        UUID NOT NULL REFERENCES services(id),
  status            appointment_status NOT NULL DEFAULT 'pending',
  start_time        TIMESTAMPTZ NOT NULL,
  end_time          TIMESTAMPTZ NOT NULL,
  buffer_start      TIMESTAMPTZ,                  -- Before buffer applied
  buffer_end        TIMESTAMPTZ,                  -- After buffer applied
  total_occupied_minutes INTEGER,                 -- Computed: duration + prep + cleaning + before_buffer + after_buffer
  notes             TEXT,
  source            TEXT DEFAULT 'reception',
  created_by        UUID REFERENCES users(id),
  cancellation_reason TEXT,
  cancelled_by      UUID REFERENCES users(id),
  cancelled_at      TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at        TIMESTAMPTZ,
  CHECK (end_time > start_time),
  CONSTRAINT no_double_booking EXCLUDE USING gist (
    doctor_id WITH =,
    tstzrange(start_time, end_time) WITH &&
  )
);

-- APPOINTMENT STATUS HISTORY
CREATE TABLE appointment_status_history (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id  UUID NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  from_status     appointment_status,
  to_status       appointment_status NOT NULL,
  changed_by      UUID REFERENCES users(id),
  reason          TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- APPOINTMENT RESCHEDULE HISTORY
CREATE TABLE appointment_reschedule_history (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id  UUID NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  old_start_time  TIMESTAMPTZ NOT NULL,
  new_start_time  TIMESTAMPTZ NOT NULL,
  reason          TEXT,
  changed_by      UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- WAITLIST
CREATE TABLE waitlist (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id       UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  doctor_id       UUID NOT NULL REFERENCES doctors(id),
  patient_id      UUID NOT NULL REFERENCES patients(id),
  service_id      UUID NOT NULL REFERENCES services(id),
  requested_date  DATE NOT NULL,
  priority        TEXT DEFAULT 'normal',
  status          TEXT DEFAULT 'waiting',
  expires_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### Layer 4: Communication Domain (Migration 00004)

```sql
-- NOTIFICATION TEMPLATES
CREATE TABLE notification_templates (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id       UUID REFERENCES clinics(id) ON DELETE CASCADE,
  code            TEXT NOT NULL,
  channel         notification_channel NOT NULL,
  subject         TEXT,
  body            TEXT NOT NULL,
  variables       TEXT[],
  is_active       BOOLEAN DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- NOTIFICATIONS
CREATE TABLE notifications (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id       UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  user_id         UUID REFERENCES users(id),
  appointment_id  UUID REFERENCES appointments(id) ON DELETE SET NULL,
  channel         notification_channel NOT NULL,
  template_id     UUID REFERENCES notification_templates(id),
  title           TEXT NOT NULL,
  body            TEXT NOT NULL,
  status          notification_status NOT NULL DEFAULT 'pending',
  provider        TEXT,                           -- Which provider sent it (resend, twilio, meta)
  provider_message_id TEXT,
  sent_at         TIMESTAMPTZ,
  delivered_at    TIMESTAMPTZ,
  error_message   TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- CONVERSATIONS
CREATE TABLE conversations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id       UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  appointment_id  UUID REFERENCES appointments(id) ON DELETE SET NULL,
  patient_id      UUID REFERENCES patients(id),
  doctor_id       UUID REFERENCES doctors(id),
  status          TEXT DEFAULT 'active',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at       TIMESTAMPTZ
);

-- MESSAGES
CREATE TABLE messages (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id       UUID NOT NULL REFERENCES users(id),
  sender_role     user_role NOT NULL,
  content         TEXT,
  message_type    message_type NOT NULL DEFAULT 'text',
  attachment_url  TEXT,
  is_read         BOOLEAN DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- WHATSAPP INTEGRATION CONFIG (per clinic)
CREATE TABLE whatsapp_config (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id       UUID UNIQUE NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  provider        TEXT NOT NULL DEFAULT 'meta',   -- meta, twilio, 360dialog
  phone_number_id TEXT,
  business_account_id TEXT,
  api_key         TEXT,                           -- Encrypted at rest
  webhook_secret  TEXT,
  is_active       BOOLEAN DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### Layer 5: Subscription & Billing (Migration 00005)

```sql
-- SUBSCRIPTION PLANS
CREATE TABLE subscription_plans (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  code            TEXT UNIQUE NOT NULL,
  description     TEXT,
  max_doctors     INTEGER,
  max_patients    INTEGER,
  price_monthly   DECIMAL(10,2) NOT NULL,
  price_yearly    DECIMAL(10,2),
  features        JSONB,
  is_active       BOOLEAN DEFAULT TRUE,
  sort_order      INTEGER DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- SUBSCRIPTIONS
CREATE TABLE subscriptions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id       UUID UNIQUE NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  plan_id         UUID NOT NULL REFERENCES subscription_plans(id),
  status          subscription_status NOT NULL DEFAULT 'trial',
  trial_ends_at   TIMESTAMPTZ,
  current_period_start TIMESTAMPTZ NOT NULL DEFAULT now(),
  current_period_end   TIMESTAMPTZ NOT NULL,
  cancelled_at    TIMESTAMPTZ,
  grace_period_end TIMESTAMPTZ,
  stripe_subscription_id TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- INVOICES (future)
CREATE TABLE invoices (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id       UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  subscription_id UUID REFERENCES subscriptions(id),
  amount          DECIMAL(10,2) NOT NULL,
  currency        TEXT DEFAULT 'USD',
  status          TEXT DEFAULT 'pending',
  stripe_invoice_id TEXT,
  paid_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### Layer 6: Audit, Data Access, Jobs & Analytics (Migration 00006)

```sql
-- AUDIT LOGS (business action audit)
CREATE TABLE audit_logs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id       UUID REFERENCES clinics(id),
  user_id         UUID REFERENCES users(id),
  action          TEXT NOT NULL,
  entity_type     TEXT NOT NULL,
  entity_id       UUID,
  old_values      JSONB,
  new_values      JSONB,
  ip_address      INET,
  user_agent      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- DATA ACCESS LOGS (healthcare compliance — every view of sensitive data)
CREATE TABLE data_access_logs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id       UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES users(id),
  action          TEXT NOT NULL,                   -- 'VIEW_PATIENT_RECORD', 'VIEW_MEDICAL_RECORD', etc.
  entity_type     TEXT NOT NULL,                   -- 'patient', 'medical_record', 'attachment'
  entity_id       UUID NOT NULL,
  classification  data_classification NOT NULL,    -- What level of data was accessed
  reason          TEXT,                            -- Optional context
  ip_address      INET,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- BACKGROUND JOBS
CREATE TABLE jobs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type            TEXT NOT NULL,                   -- 'reminder', 'whatsapp', 'report', 'analytics', 'cleanup'
  payload         JSONB NOT NULL,
  status          job_status NOT NULL DEFAULT 'pending',
  priority        INTEGER DEFAULT 0,
  retry_count     INTEGER DEFAULT 0,
  max_retries     INTEGER DEFAULT 3,
  scheduled_at    TIMESTAMPTZ,
  started_at      TIMESTAMPTZ,
  completed_at    TIMESTAMPTZ,
  error_message   TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ANALYTICS (daily aggregation)
CREATE TABLE analytics_daily (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id           UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  date                DATE NOT NULL,
  total_appointments  INTEGER DEFAULT 0,
  completed           INTEGER DEFAULT 0,
  cancelled           INTEGER DEFAULT 0,
  no_shows            INTEGER DEFAULT 0,
  new_patients        INTEGER DEFAULT 0,
  total_patients      INTEGER DEFAULT 0,
  revenue             DECIMAL(12,2) DEFAULT 0,
  UNIQUE (clinic_id, date)
);
```

### RLS Policies (Migration 00007)

```sql
-- Enable RLS on all business tables
ALTER TABLE clinics ENABLE ROW LEVEL SECURITY;
ALTER TABLE doctors ENABLE ROW LEVEL SECURITY;
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE patient_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE data_access_logs ENABLE ROW LEVEL SECURITY;

-- Tenant isolation policy (example for appointments)
CREATE POLICY tenant_isolation ON appointments
  FOR ALL USING (
    clinic_id = (SELECT clinic_id FROM clinic_users WHERE user_id = auth.uid() LIMIT 1)
  );

-- Sensitive data access requires higher privilege
CREATE POLICY sensitive_data_access ON medical_records
  FOR SELECT USING (
    classification != 'sensitive'
    OR EXISTS (
      SELECT 1 FROM clinic_users
      WHERE user_id = auth.uid()
        AND clinic_id = medical_records.clinic_id
        AND role IN ('owner', 'manager', 'super_admin', 'support')
    )
    OR doctor_id = (SELECT id FROM doctors WHERE user_id = auth.uid() LIMIT 1)
  );

-- Super admin sees everything
CREATE POLICY super_admin_access ON appointments
  FOR ALL USING (
    EXISTS (SELECT 1 FROM clinic_users WHERE user_id = auth.uid() AND role = 'super_admin')
  );
```

### Index Strategy (Migration 00008)

```sql
-- Appointments
CREATE INDEX idx_appointments_clinic_start ON appointments (clinic_id, start_time);
CREATE INDEX idx_appointments_doctor_start ON appointments (doctor_id, start_time);
CREATE INDEX idx_appointments_patient ON appointments (patient_id, created_at);
CREATE INDEX idx_appointments_status ON appointments (status);

-- Doctors
CREATE INDEX idx_doctors_clinic ON doctors (clinic_id);
CREATE INDEX idx_doctors_specialty ON doctors (specialty_id);

-- Patients
CREATE INDEX idx_patients_clinic ON patients (clinic_id);
CREATE INDEX idx_patients_phone ON patients (phone);
CREATE INDEX idx_patients_name ON patients (first_name, last_name);
CREATE INDEX idx_patients_national_id ON patients (national_id) WHERE national_id IS NOT NULL;

-- Medical records
CREATE INDEX idx_medical_records_patient ON medical_records (patient_id);
CREATE INDEX idx_medical_records_appointment ON medical_records (appointment_id);

-- Jobs
CREATE INDEX idx_jobs_status_scheduled ON jobs (status, scheduled_at) WHERE status = 'pending';

-- Audit & Access logs
CREATE INDEX idx_audit_logs_clinic_created ON audit_logs (clinic_id, created_at DESC);
CREATE INDEX idx_data_access_logs_entity ON data_access_logs (entity_type, entity_id, created_at DESC);

-- Notifications
CREATE INDEX idx_notifications_user ON notifications (user_id, created_at DESC);
CREATE INDEX idx_notifications_status ON notifications (status) WHERE status = 'pending';
```

### Seed Data (Migration 00009)

```sql
-- Roles
INSERT INTO roles (name) VALUES
  ('super_admin'), ('support'), ('owner'), ('manager'), ('receptionist'), ('doctor'), ('nurse');

-- Subscription Plans (launch pricing — market entry rates)
INSERT INTO subscription_plans (name, code, max_doctors, max_patients, price_monthly, features, sort_order) VALUES
  ('Starter', 'starter', 1, NULL, 9.00,
   '{"appointments": true, "calendar": true, "patients": true, "online_booking": true}',
   1),
  ('Professional', 'professional', 5, NULL, 29.00,
   '{"appointments": true, "calendar": true, "patients": true, "reports": true, "patient_portal": true}',
   2),
  ('Business', 'business', NULL, NULL, 79.00,
   '{"appointments": true, "calendar": true, "patients": true, "reports": true, "chat": true, "whatsapp": true, "advanced_reports": true}',
   3),
  ('Enterprise', 'enterprise', NULL, NULL, 0,
   '{"all": true, "custom": true}',
   4);

-- Specialties
INSERT INTO specialties (name, name_ar) VALUES
  ('General Practice', 'طب عام'),
  ('Dentistry', 'طب أسنان'),
  ('Pediatrics', 'طب أطفال'),
  ('Dermatology', 'جلدية'),
  ('Gynecology', 'نسائية'),
  ('Laboratory', 'مختبر'),
  ('Orthopedics', 'عظام'),
  ('ENT', 'أنف وأذن وحنجرة'),
  ('Ophthalmology', 'عيون'),
  ('Cardiology', 'قلب');

-- Appointment statuses seed
INSERT INTO appointment_status_history defaults are handled by application logic.
```

---

## 3. Scheduling Engine Design

The scheduling engine is the core competitive advantage. It lives in `supabase/functions/scheduling-engine/`.

### Enhanced Algorithm (with buffers and slot intervals)

```
INPUT:  clinic_id, doctor_id, service_id, date
OUTPUT: List of available time slots

1. LOAD clinic working hours + slot_interval_minutes
2. LOAD doctor working hours (override clinic defaults)
3. LOAD doctor breaks for that day
4. LOAD clinic holidays for that date
5. LOAD doctor holidays for that date
6. LOAD existing appointments for doctor on date
7. LOAD service details:
   - duration_minutes
   - preparation_minutes
   - cleaning_minutes
   - before_buffer
   - after_buffer
8. LOAD doctor before_buffer_minutes + after_buffer_minutes
9. LOAD doctor_service override buffers (if exists)
10. CALCULATE:
    effective_before_buffer = MAX(service.before_buffer, doctor.before_buffer, doctor_service.before_buffer_override ?? 0)
    effective_after_buffer  = MAX(service.after_buffer,  doctor.after_buffer,  doctor_service.after_buffer_override ?? 0)
    total_occupied = duration_minutes + preparation_minutes + cleaning_minutes
                    + effective_before_buffer + effective_after_buffer
11. For each free time block in doctor's schedule:
    a. Subtract break times
    b. Subtract holiday blocks
    c. From remaining, subtract existing appointments + their effective_buffers
    d. For each remaining contiguous free segment:
       - Apply slot_interval granularity (round to nearest interval)
       - For each candidate start_time where segment >= total_occupied:
         → yield start_time as available slot
12. Return sorted list of slots
```

### Total Occupied Time Formula

```
total_occupied =
  service.duration_minutes
  + service.preparation_minutes
  + service.cleaning_minutes
  + MAX(service.before_buffer, doctor.before_buffer_minutes, doctor_service.before_buffer_override)
  + MAX(service.after_buffer,  doctor.after_buffer_minutes,  doctor_service.after_buffer_override)
```

### Example: Dermatology Consultation

| Component | Minutes |
|-----------|---------|
| Consultation duration | 30 |
| Preparation | 5 |
| Doctor cleaning | 0 |
| Room preparation | 10 |
| Before buffer | 5 |
| After buffer | 5 |
| **Total occupied** | **55** |

### Key Business Rules Enforced

- No double-booking (exclusion constraint + application check)
- No appointments outside working hours
- No appointments during breaks or holidays
- Doctor max daily appointments cap
- Emergency appointments shift queue (with notifications)
- Reschedule = cancel old + create new (keep history)
- Cancellation requires reason, user, timestamp
- Slot generation respects clinic `slot_interval_minutes` (default 15)

---

## 4. Technology Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Frontend** | Next.js 15 + React 19 + TypeScript | Web applications |
| **Styling** | Tailwind CSS v4 | Utility-first CSS |
| **State/Data** | TanStack Query v5 | Server state, caching, mutations |
| **Forms** | React Hook Form + Zod | Form management + type-safe validation |
| **Design System** | shadcn/ui + Radix Primitives | Accessible component primitives |
| **Icons** | Lucide React | Consistent icon set |
| **Internationalization** | next-intl | i18n with RTL support |
| **Backend/Database** | Supabase (PostgreSQL) | Database, Auth, Storage, Realtime |
| **Auth** | Supabase Auth | Email + Google OAuth |
| **Serverless** | Supabase Edge Functions (Deno) | Scheduling engine, notifications, jobs |
| **Hosting** | Vercel (frontend) + Supabase Cloud (backend) | Production hosting |
| **DNS/Security** | Cloudflare | DNS, WAF, CDN, SSL, rate limiting |
| **Email** | Resend | Transactional email |
| **Testing** | Vitest + Testing Library + Playwright | Unit, integration, E2E |

---

## 5. Communication Provider Abstraction

```
packages/communication/
├── src/
│   ├── providers/
│   │   ├── whatsapp/
│   │   │   ├── interface.ts      # IWhatsAppProvider
│   │   │   ├── meta.ts           # Meta WhatsApp Business API
│   │   │   ├── twilio.ts         # Twilio WhatsApp
│   │   │   └── 360dialog.ts      # 360Dialog WhatsApp
│   │   ├── email/
│   │   │   ├── interface.ts      # IEmailProvider
│   │   │   └── resend.ts         # Resend.com
│   │   └── sms/
│   │       ├── interface.ts      # ISmsProvider
│   │       └── twilio.ts         # Twilio SMS
│   ├── index.ts                  # Factory: getProvider(type, name)
│   └── types.ts
```

Why: Providers change. Meta API terms change. Twilio pricing changes. The abstraction prevents rewrites.

---

## 6. Onboarding Wizard Design

After registration, the clinic owner sees the Setup Wizard (never an empty dashboard):

| Step | Screen | Fields | Completion % |
|------|--------|--------|-------------|
| 1 | Clinic Information | Name, phone, address, country, city, timezone, logo | 20% |
| 2 | Working Hours | Set weekly schedule (per day: start, end, off days) | 35% |
| 3 | Add Doctors | Name, specialty, phone, email, schedule (optional — can skip) | 50% |
| 4 | Create Services | Name, duration, preparation, cleaning, color, price | 65% |
| 5 | Invite Staff | Email invitations for receptionists, managers (optional) | 80% |
| 6 | Ready | Summary + "Go to Dashboard" CTA | 100% |

Progress bar always visible. Completion saved to `clinics.setup_completion`. User can exit and resume later.

---

## 7. Demo Mode

For sales and exploration:

- New signups see "Explore Demo Clinic" on first login
- Demo clinics have `clinics.is_demo = TRUE`
- Demo data is pre-seeded with realistic but clearly labelled fake data
- Demo data is NEVER mixed with real production data
- Demo clinics cannot create real appointments or send real notifications
- A banner is always visible: "You are in Demo Mode — data is not real"

---

## 8. Background Job System

All async work goes through the `jobs` table:

| Job Type | Payload | Schedule | Handler |
|----------|---------|----------|---------|
| `reminder` | `{appointment_id, channel}` | 24h/2h/15min before | Send notification |
| `notification` | `{notification_id}` | Immediate | Deliver via provider |
| `analytics` | `{clinic_id, date}` | Daily at midnight | Aggregate daily stats |
| `cleanup` | — | Hourly | Expired sessions, soft-delete purge |
| `whatsapp` | `{message_id}` | Immediate | Send via WhatsApp provider |
| `report` | `{report_id}` | On demand | Generate and deliver report |

---

## 9. AI Foundation (Future — Prepared Now)

`packages/ai/` — not built yet, but structure reserved:

```
packages/ai/
├── src/
│   ├── types.ts              # AI request/response types
│   ├── prompts.ts            # System prompts for common tasks
│   │   ├── find-slots.ts
│   │   ├── predict-delays.ts
│   │   ├── optimize-schedule.ts
│   │   └── answer-question.ts
│   └── index.ts              # AI service factory (future: OpenAI, Claude, etc.)
```

The AI can only **recommend, suggest, predict, explain** — never modify data without human approval (per Business Rules §20).

---

## 10. Healthcare Data Classification

Every data field in COS has a classification:

| Level | Definition | Examples | Access Control |
|-------|-----------|----------|---------------|
| **PUBLIC** | No patient identity | Clinic name, doctor name, specialty, service name | Anyone |
| **PRIVATE** | Personal but not medical | Patient phone, email, address | Clinic staff with role ≥ receptionist |
| **SENSITIVE** | Medical information | Medical notes, diagnosis, test results | Clinic owner, manager, treating doctor |
| **RESTRICTED** | Highly confidential | National ID, insurance number | Owner, manager only; logged always |

Every access to SENSITIVE or RESTRICTED data is recorded in `data_access_logs`:
- Who accessed it
- When
- What they viewed
- Why (optional)

---

## 11. Subscription Pricing (Launch Strategy)

Market entry pricing for Lebanon — focused on adoption:

| Plan | Price | Max Doctors | Key Features |
|------|-------|------------|--------------|
| **Starter** | **$9/mo** | 1 | Appointments, calendar, patients, online booking |
| **Professional** | **$29/mo** | 5 | + Reports, patient portal, notifications |
| **Business** | **$79/mo** | Unlimited | + WhatsApp, advanced reports, chat, multiple branches |
| **Enterprise** | **Custom** | Unlimited | All features, custom SLA, dedicated support |

Goal: Get 50-100 clinics onboard first. Increase pricing after validation.

---

## 12. Development Phases & Roadmap

### Phase 0: Foundation Setup (Week 1)

- [ ] Initialize monorepo (apps/web, apps/marketing, apps/admin, packages/*)
- [ ] Configure Next.js 15 + TypeScript + Tailwind + ESLint + Prettier
- [ ] Set up Supabase project (database, auth, storage)
- [ ] Configure Cloudflare DNS + WAF
- [ ] Set up Vercel deployment (3 projects: marketing, web, admin)
- [ ] Create design system components (Button, Input, Card, Modal, Table, etc.)
- [ ] Set up i18n (next-intl with ar/en) + RTL support
- [ ] Set up TanStack Query + provider
- [ ] Create shared types package
- [ ] Run migration 00001 (base schema)
- [ ] Run migration 00007 (RLS policies)
- [ ] Run migration 00008 (indexes)
- [ ] Run migration 00009 (seed data)
- [ ] Set up CI pipeline

### Phase 1: Authentication & Multi-Tenancy (Week 2)

- [ ] Implement Supabase Auth (email + Google)
- [ ] Build Login page (apps/web)
- [ ] Build Register page (creates user + clinic + owner + trial)
- [ ] Build Forgot/Reset Password
- [ ] Auth middleware (session + clinic validation)
- [ ] AuthProvider + useAuth hook
- [ ] Onboarding Wizard (6 steps)
- [ ] RBAC permission checking (hooks + middleware)

### Phase 2: Clinic Operations CRUD (Week 3-4)

- [ ] Clinic profile management
- [ ] Doctor CRUD + profile + schedule editor
- [ ] Service CRUD + categories
- [ ] Patient CRUD + search + duplicate prevention
- [ ] Working hours editor (clinic + doctor overrides)
- [ ] Breaks + holidays management
- [ ] RLS policy verification

### Phase 3: Scheduling Engine (Week 5-6) — CRITICAL

- [ ] Build scheduling engine Edge Function
- [ ] Slot generation with buffers + intervals
- [ ] Availability API endpoint
- [ ] Appointment CRUD with engine integration
- [ ] All business rules enforced
- [ ] Calendar views (daily, weekly, monthly, timeline)
- [ ] Appointment status lifecycle
- [ ] History tracking
- [ ] Unit tests for engine

### Phase 4: Reception & Doctor Workspaces (Week 7-8)

- [ ] Reception dashboard (queue, timeline, patient card)
- [ ] Check-in workflow
- [ ] Walk-in + emergency appointment
- [ ] Emergency shift + notify
- [ ] Doctor workspace (schedule, start/complete, delay)
- [ ] Realtime queue updates

### Phase 5: Patient Portal (Week 9)

- [ ] Public booking flow (end-to-end)
- [ ] Patient account (upcoming, history)
- [ ] Cancel/reschedule from portal
- [ ] Email notifications (Resend)
- [ ] Booking confirmation + reminders

### Phase 6: Communication (Week 10)

- [ ] In-app notification center
- [ ] Notification templates (configurable per clinic)
- [ ] Background reminder jobs
- [ ] Live chat with Supabase Realtime
- [ ] WhatsApp provider abstraction + Meta integration
- [ ] WhatsApp template messages

### Phase 7: Business Layer (Week 11) — COMPLETE

- [x] Subscription enforcement
- [x] Plan limits checking
- [x] Dashboard analytics
- [x] Reports (CSV, PDF export)
- [x] SaaS Admin Panel (apps/admin)

### Phase 8: Polish & Launch Prep (Week 12)

- [ ] Demo mode
- [ ] Dark mode finalization
- [ ] Full RTL polish
- [ ] Error pages (401, 403, 404, 500)
- [ ] Empty states + skeletons
- [ ] Global search (CTRL+K)
- [ ] Keyboard shortcuts
- [ ] WCAG AA accessibility audit
- [ ] E2E tests (Playwright)
- [ ] Performance optimization
- [ ] Security audit
- [ ] Marketing site (apps/marketing)

---

## 13. Final Architecture

```
                    COS PLATFORM
                         │
                    Cloudflare
                 (DNS, WAF, CDN, SSL, Rate Limiting)
                         │
            ┌────────────┼────────────┐
            │            │            │
       apps/marketing  apps/web    apps/admin
       (Vercel)        (Vercel)    (Vercel)
            │            │            │
            └────────────┼────────────┘
                         │
                     Supabase
                ┌───────┼───────┐
                │       │       │
          PostgreSQL  Auth   Storage
                │       │       │
          Realtime  Edge Functions
                         │
              ┌──────────┼──────────┐
              │          │          │
         packages/   packages/  packages/
         shared    communic.     ai
              │          │          │
              └──────────┼──────────┘
                         │
              Future Integrations:
              Stripe | WhatsApp | Resend | AI Providers
```

---

## 14. Final Database Migration Order

| # | Migration | Contents |
|---|-----------|----------|
| 00001 | Base Schema | ENUMS, organizations, clinics, users, clinic_users, roles, permissions, role_permissions |
| 00002 | Medical Domain | specialties, doctors, working_hours, breaks, holidays, service_categories, services, doctor_services, patients, patient_profiles, medical_records, attachments, patient_tags |
| 00003 | Scheduling Domain | working_hours, holidays, appointments, appointment_status_history, appointment_reschedule_history, waitlist |
| 00004 | Communication | notification_templates, notifications, conversations, messages, whatsapp_config |
| 00005 | Subscription | subscription_plans, subscriptions, invoices |
| 00006 | Audit & Jobs | audit_logs, data_access_logs, jobs, analytics_daily |
| 00007 | RLS Policies | Enable RLS on all tables + tenant isolation + sensitive data policies |
| 00008 | Indexes | Performance indexes on all query paths |
| 00009 | Seed Data | Roles, permissions, subscription plans, specialties |

---

**Updated plan is complete with all 14 corrections applied. Ready for Database Migration Review.**
