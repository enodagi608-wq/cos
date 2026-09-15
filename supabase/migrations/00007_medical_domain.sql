-- COS Database: Medical Domain
-- Doctors, patients, services, and medical records.

CREATE TABLE specialties (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL,
  name_ar       TEXT,
  description   TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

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
  before_buffer_minutes   INTEGER DEFAULT 0,
  after_buffer_minutes    INTEGER DEFAULT 0,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at              TIMESTAMPTZ,
  deleted_by              UUID,
  deletion_reason         TEXT
);

CREATE TABLE doctor_working_hours (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id     UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  day_of_week   INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time    TIME NOT NULL,
  end_time      TIME NOT NULL,
  is_active     BOOLEAN DEFAULT TRUE,
  UNIQUE (doctor_id, day_of_week)
);

CREATE TABLE doctor_breaks (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id     UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  day_of_week   INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time    TIME NOT NULL,
  end_time      TIME NOT NULL,
  reason        TEXT,
  UNIQUE (doctor_id, day_of_week, start_time)
);

CREATE TABLE doctor_holidays (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id     UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  start_date    DATE NOT NULL,
  end_date      DATE NOT NULL,
  reason        TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);

CREATE TABLE service_categories (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id     UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  name_ar       TEXT,
  color         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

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
  before_buffer       INTEGER DEFAULT 0,
  after_buffer        INTEGER DEFAULT 0,
  color               TEXT DEFAULT '#10B981',
  price               DECIMAL(10,2),
  active              BOOLEAN DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at          TIMESTAMPTZ
);

CREATE TABLE doctor_services (
  doctor_id               UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  service_id              UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  price_override          DECIMAL(10,2),
  before_buffer_override  INTEGER,
  after_buffer_override   INTEGER,
  PRIMARY KEY (doctor_id, service_id)
);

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
  identity_hash   TEXT UNIQUE,
  notes           TEXT,
  status          TEXT DEFAULT 'active',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ,
  deleted_by      UUID,
  deletion_reason TEXT
);

COMMENT ON COLUMN patients.identity_hash IS 'SHA-256 hash of phone+email+national_id for duplicate detection. Never exposed via API.';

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

-- Future medical data (structure reserved)
CREATE TABLE patient_profiles (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id              UUID UNIQUE NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  blood_type              TEXT,
  allergies               TEXT[],
  chronic_conditions      TEXT[],
  emergency_contact_name  TEXT,
  emergency_contact_phone TEXT,
  insurance_provider      TEXT,
  insurance_number        TEXT,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE medical_records (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id       UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  doctor_id       UUID REFERENCES doctors(id),
  appointment_id  UUID REFERENCES appointments(id),
  record_type     TEXT NOT NULL,
  title           TEXT NOT NULL,
  content         TEXT,
  classification  data_classification DEFAULT 'sensitive',
  created_by      UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE attachments (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id         UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id        UUID REFERENCES patients(id) ON DELETE CASCADE,
  medical_record_id UUID REFERENCES medical_records(id) ON DELETE CASCADE,
  appointment_id    UUID REFERENCES appointments(id) ON DELETE SET NULL,
  file_url          TEXT NOT NULL,
  file_type         TEXT NOT NULL,
  file_size         INTEGER,
  classification    data_classification DEFAULT 'sensitive',
  uploaded_by       UUID REFERENCES users(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
