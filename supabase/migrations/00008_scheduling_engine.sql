-- COS Database: Scheduling Engine
-- THE HEART — appointments, calendar, waitlist.

CREATE TABLE working_hours (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id     UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  day_of_week   INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time    TIME NOT NULL,
  end_time      TIME NOT NULL,
  is_active     BOOLEAN DEFAULT TRUE,
  UNIQUE (clinic_id, day_of_week)
);

CREATE TABLE holidays (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id     UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  date          DATE NOT NULL,
  is_recurring  BOOLEAN DEFAULT FALSE,
  UNIQUE (clinic_id, date)
);

CREATE TABLE appointments (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_number      TEXT UNIQUE NOT NULL,
  clinic_id               UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  doctor_id               UUID NOT NULL REFERENCES doctors(id),
  patient_id              UUID NOT NULL REFERENCES patients(id),
  service_id              UUID NOT NULL REFERENCES services(id),
  status                  appointment_status NOT NULL DEFAULT 'pending',
  start_time              TIMESTAMPTZ NOT NULL,
  end_time                TIMESTAMPTZ NOT NULL,
  buffer_start            TIMESTAMPTZ,
  buffer_end              TIMESTAMPTZ,
  total_occupied_minutes  INTEGER,
  timezone                TEXT NOT NULL DEFAULT 'Asia/Beirut',
  notes                   TEXT,
  source                  TEXT DEFAULT 'reception',
  created_by              UUID REFERENCES users(id),
  cancellation_reason     TEXT,
  cancelled_by            UUID REFERENCES users(id),
  cancelled_at            TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at              TIMESTAMPTZ,
  deleted_by              UUID,
  deletion_reason         TEXT,
  CHECK (end_time > start_time),
  CONSTRAINT no_double_booking EXCLUDE USING gist (
    doctor_id WITH =,
    tstzrange(start_time, end_time) WITH &&
  )
);

COMMENT ON TABLE appointments IS 'Core appointment table with exclusion constraint preventing double-booking';
COMMENT ON COLUMN appointments.timezone IS 'Clinic timezone at time of booking — stored alongside UTC timestamps';

ALTER TABLE medical_records
  ADD COLUMN appointment_id UUID REFERENCES appointments(id);

ALTER TABLE attachments
  ADD COLUMN appointment_id UUID REFERENCES appointments(id) ON DELETE SET NULL;

CREATE TABLE appointment_status_history (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id  UUID NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  from_status     appointment_status,
  to_status       appointment_status NOT NULL,
  changed_by      UUID REFERENCES users(id),
  reason          TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE appointment_reschedule_history (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id  UUID NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  old_start_time  TIMESTAMPTZ NOT NULL,
  new_start_time  TIMESTAMPTZ NOT NULL,
  reason          TEXT,
  changed_by      UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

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
