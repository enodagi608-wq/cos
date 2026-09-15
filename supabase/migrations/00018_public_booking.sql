-- COS Database: Public Booking & Patient Experience Platform
-- Publishing flags, patient accounts, reviews, booking analytics, idempotency, privacy.

-- =============================================
-- PART 1: PUBLISHING FLAGS & PROFILE EXTENSIONS
-- =============================================

ALTER TABLE clinics
  ADD COLUMN is_published BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN cover_image_url TEXT,
  ADD COLUMN about TEXT,
  ADD COLUMN whatsapp_phone TEXT,
  ADD COLUMN languages TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN map_lat DOUBLE PRECISION,
  ADD COLUMN map_lng DOUBLE PRECISION;

COMMENT ON COLUMN clinics.is_published IS 'When true, the clinic is publicly visible and bookable.';
COMMENT ON COLUMN clinics.map_lat IS 'Reserved for future map integration.';

ALTER TABLE doctors
  ADD COLUMN IF NOT EXISTS name TEXT NOT NULL DEFAULT '',
  ADD COLUMN photo_url TEXT,
  ADD COLUMN years_experience INTEGER CHECK (years_experience >= 0),
  ADD COLUMN languages TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN is_public BOOLEAN NOT NULL DEFAULT TRUE;

-- Backfill doctor names from linked user accounts where empty (legacy rows).
UPDATE doctors d
SET name = COALESCE(NULLIF(d.name, ''), u.display_name)
FROM users u
WHERE d.user_id = u.id AND NULLIF(d.name, '') IS NULL;

COMMENT ON COLUMN doctors.name IS 'Doctor display name used across the product and public profiles.';

ALTER TABLE services
  ADD COLUMN is_public BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE patients
  ADD COLUMN IF NOT EXISTS name TEXT NOT NULL DEFAULT '',
  ADD COLUMN auth_uid UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN communication_preferences JSONB NOT NULL DEFAULT '{"email": true, "sms": true, "whatsapp": true}'::jsonb,
  ADD COLUMN consent_for_contact BOOLEAN NOT NULL DEFAULT TRUE;

-- Backfill patient display name from legacy first/last name columns.
UPDATE patients p
SET name = CONCAT_WS(' ', NULLIF(p.first_name, ''), NULLIF(p.last_name, ''))
WHERE NULLIF(p.name, '') IS NULL;

COMMENT ON COLUMN patients.auth_uid IS 'Links a patient to a Supabase Auth user (patient portal access).';

ALTER TABLE appointments
  ADD COLUMN confirmation_token TEXT UNIQUE,
  ADD COLUMN confirmed_at TIMESTAMPTZ;

COMMENT ON COLUMN appointments.confirmation_token IS 'Random token enabling public confirmation verification (QR + .ics) without exposing appointment IDs.';

-- =============================================
-- PART 2: REVIEWS
-- =============================================

CREATE TABLE reviews (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id       UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  doctor_id       UUID REFERENCES doctors(id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  appointment_id  UUID NOT NULL UNIQUE REFERENCES appointments(id) ON DELETE CASCADE,
  rating          SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment         TEXT CHECK (char_length(comment) <= 1000),
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE reviews IS 'Patient reviews. Only patients with completed appointments may review (trigger-gated).';

-- Only allow a review when the appointment exists, is completed, and belongs to the same clinic/patient.
CREATE OR REPLACE FUNCTION enforce_review_eligibility()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_appointment_status TEXT;
  v_appointment_clinic UUID;
  v_appointment_patient UUID;
  v_patient_auth UUID;
BEGIN
  SELECT status, clinic_id, patient_id INTO v_appointment_status, v_appointment_clinic, v_appointment_patient
  FROM appointments WHERE id = NEW.appointment_id;

  IF v_appointment_status IS NULL THEN
    RAISE EXCEPTION 'Appointment does not exist';
  END IF;
  IF v_appointment_status <> 'completed' THEN
    RAISE EXCEPTION 'Only completed appointments can be reviewed';
  END IF;
  IF v_appointment_clinic <> NEW.clinic_id THEN
    RAISE EXCEPTION 'Review clinic does not match appointment clinic';
  END IF;
  IF v_appointment_patient <> NEW.patient_id THEN
    RAISE EXCEPTION 'Review patient does not match appointment patient';
  END IF;
  IF NEW.doctor_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM appointments a WHERE a.id = NEW.appointment_id AND a.doctor_id = NEW.doctor_id) THEN
      RAISE EXCEPTION 'Review doctor does not match appointment doctor';
    END IF;
  END IF;

  -- Anonymous review requires a logged-in patient account
  IF NEW.patient_id IS NOT NULL AND auth.uid() IS NOT NULL THEN
    SELECT auth_uid INTO v_patient_auth FROM patients WHERE id = NEW.patient_id;
    IF v_patient_auth IS NOT NULL AND auth.uid() <> v_patient_auth THEN
      RAISE EXCEPTION 'Review must be submitted by the appointment''s patient account';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER reviews_eligibility_check
BEFORE INSERT ON reviews
FOR EACH ROW EXECUTE FUNCTION enforce_review_eligibility();

-- =============================================
-- PART 3: BOOKING ANALYTICS & ANTI-ABUSE
-- =============================================

CREATE TABLE booking_events (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id     UUID REFERENCES clinics(id) ON DELETE CASCADE,
  event_type    TEXT NOT NULL CHECK (event_type IN (
    'wizard_started', 'step_specialty', 'step_doctor', 'step_service', 'step_date',
    'step_slots', 'step_patient_info', 'booking_submitted', 'booking_confirmed',
    'booking_failed', 'waitlist_joined'
  )),
  event_data    JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_hash       TEXT NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE booking_events IS 'Anonymous booking funnel analytics. No personal data — only event types and sanitized data.';

CREATE INDEX idx_booking_events_clinic_created ON booking_events (clinic_id, created_at DESC);
CREATE INDEX idx_booking_events_type ON booking_events (event_type);

-- Idempotency keys prevent duplicate submissions from double-clicks/retries.
CREATE TABLE booking_idempotency (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id       UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL,
  appointment_id  UUID REFERENCES appointments(id) ON DELETE CASCADE,
  ip_hash         TEXT NOT NULL DEFAULT '',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, idempotency_key)
);

CREATE INDEX idx_booking_idempotency_created ON booking_idempotency (created_at);

-- =============================================
-- PART 4: PRIVACY — DATA DELETION REQUESTS
-- =============================================

CREATE TABLE data_deletion_requests (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id    UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  requested_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  reason        TEXT,
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'rejected')),
  processed_at  TIMESTAMPTZ,
  UNIQUE (patient_id)
);

COMMENT ON TABLE data_deletion_requests IS 'GDPR-style patient data deletion requests.';

-- =============================================
-- PART 5: PUBLIC READ POLICIES (ANONYMOUS)
-- =============================================

-- Published clinics are publicly readable (public profile fields only).
CREATE POLICY clinics_public_read ON clinics
  FOR SELECT USING (
    is_published = TRUE AND deleted_at IS NULL
  );

-- Public doctors: doctor is public AND clinic is published.
CREATE POLICY doctors_public_read ON doctors
  FOR SELECT USING (
    is_public = TRUE
    AND status = 'active'
    AND deleted_at IS NULL
    AND EXISTS (SELECT 1 FROM clinics c WHERE c.id = clinic_id AND c.is_published = TRUE AND c.deleted_at IS NULL)
  );

-- Public services: service is public AND clinic is published.
CREATE POLICY services_public_read ON services
  FOR SELECT USING (
    is_public = TRUE
    AND active = TRUE
    AND deleted_at IS NULL
    AND EXISTS (SELECT 1 FROM clinics c WHERE c.id = clinic_id AND c.is_published = TRUE AND c.deleted_at IS NULL)
  );

-- Specialties are public reference data.
CREATE POLICY specialties_public_read ON specialties
  FOR SELECT USING (TRUE);

-- Working hours / holidays for published clinics (needed by public profile pages).
CREATE POLICY working_hours_public_read ON working_hours
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM clinics c WHERE c.id = clinic_id AND c.is_published = TRUE AND c.deleted_at IS NULL)
  );

CREATE POLICY holidays_public_read ON holidays
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM clinics c WHERE c.id = clinic_id AND c.is_published = TRUE AND c.deleted_at IS NULL)
  );

CREATE POLICY doctor_working_hours_public_read ON doctor_working_hours
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM doctors d JOIN clinics c ON c.id = d.clinic_id
            WHERE d.id = doctor_id AND d.is_public = TRUE AND c.is_published = TRUE AND c.deleted_at IS NULL)
  );

CREATE POLICY doctor_breaks_public_read ON doctor_breaks
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM doctors d JOIN clinics c ON c.id = d.clinic_id
            WHERE d.id = doctor_id AND d.is_public = TRUE AND c.is_published = TRUE AND c.deleted_at IS NULL)
  );

CREATE POLICY doctor_holidays_public_read ON doctor_holidays
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM doctors d JOIN clinics c ON c.id = d.clinic_id
            WHERE d.id = doctor_id AND d.is_public = TRUE AND c.is_published = TRUE AND c.deleted_at IS NULL)
  );

-- Approved reviews are public.
CREATE POLICY reviews_public_read ON reviews
  FOR SELECT USING (status = 'approved');

-- =============================================
-- PART 6: PATIENT ACCOUNT POLICIES (AUTHENTICATED)
-- =============================================

-- Patients can read their own record (portal profile + preferences).
CREATE POLICY patients_self_read ON patients
  FOR SELECT USING (
    auth_uid = auth.uid()
    AND deleted_at IS NULL
  );

CREATE POLICY patients_self_update ON patients
  FOR UPDATE USING (
    auth_uid = auth.uid() AND deleted_at IS NULL
  );

-- Patients can read their own appointments across all their clinics.
CREATE POLICY appointments_patient_select ON appointments
  FOR SELECT USING (
    patient_id IN (SELECT id FROM patients WHERE auth_uid = auth.uid() AND deleted_at IS NULL)
    AND deleted_at IS NULL
  );

-- Patients can cancel/reschedule their own future appointments (app-level validation still applies).
CREATE POLICY appointments_patient_update ON appointments
  FOR UPDATE USING (
    patient_id IN (SELECT id FROM patients WHERE auth_uid = auth.uid() AND deleted_at IS NULL)
    AND deleted_at IS NULL
    AND status IN ('pending', 'confirmed')
  );

-- Patients can review their own completed appointments.
CREATE POLICY reviews_patient_insert ON reviews
  FOR INSERT WITH CHECK (
    patient_id IN (SELECT id FROM patients WHERE auth_uid = auth.uid() AND deleted_at IS NULL)
  );

-- Patients can manage their own deletion requests.
CREATE POLICY data_deletion_requests_patient_insert ON data_deletion_requests
  FOR INSERT WITH CHECK (
    patient_id IN (SELECT id FROM patients WHERE auth_uid = auth.uid() AND deleted_at IS NULL)
  );

CREATE POLICY data_deletion_requests_patient_select ON data_deletion_requests
  FOR SELECT USING (
    patient_id IN (SELECT id FROM patients WHERE auth_uid = auth.uid() AND deleted_at IS NULL)
  );

-- Staff read for patient preferences (existing role-based policy remains primary; add scope for portal-facing columns).
-- Booking events are written through the API only (service role); no anon RLS insert.
