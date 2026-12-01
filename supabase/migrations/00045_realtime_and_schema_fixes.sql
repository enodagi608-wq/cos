-- COS Database: Realtime Publications, Missing Columns & Onboarding/Schema Alignment

-- =============================================
-- 1. DOCTORS TABLE ALIGNMENT
-- =============================================
ALTER TABLE doctors
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS biography TEXT,
  ADD COLUMN IF NOT EXISTS booking_visibility TEXT NOT NULL DEFAULT 'visible' CHECK (booking_visibility IN ('visible', 'hidden', 'by_invitation')),
  ADD COLUMN IF NOT EXISTS online_booking_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users(id) ON DELETE SET NULL;

UPDATE doctors
SET biography = COALESCE(biography, bio)
WHERE biography IS NULL AND bio IS NOT NULL;

-- =============================================
-- 2. DOCTOR WORKING HOURS & BREAKS ALIGNMENT
-- =============================================
ALTER TABLE doctor_working_hours
  ADD COLUMN IF NOT EXISTS clinic_id UUID REFERENCES clinics(id) ON DELETE CASCADE;

ALTER TABLE doctor_working_hours
  ALTER COLUMN doctor_id DROP NOT NULL;

UPDATE doctor_working_hours dwh
SET clinic_id = d.clinic_id
FROM doctors d
WHERE dwh.doctor_id = d.id AND dwh.clinic_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_doctor_working_hours_clinic_default
  ON doctor_working_hours (clinic_id, day_of_week)
  WHERE doctor_id IS NULL;

DROP POLICY IF EXISTS doctor_working_hours_select ON doctor_working_hours;
DROP POLICY IF EXISTS doctor_working_hours_insert ON doctor_working_hours;
DROP POLICY IF EXISTS doctor_working_hours_update ON doctor_working_hours;
DROP POLICY IF EXISTS doctor_working_hours_delete ON doctor_working_hours;
DROP POLICY IF EXISTS doctor_working_hours_public_read ON doctor_working_hours;

CREATE POLICY doctor_working_hours_select ON doctor_working_hours
  FOR SELECT USING (
    COALESCE(clinic_id, (SELECT clinic_id FROM doctors WHERE id = doctor_id)) = get_current_clinic_id()
    OR user_has_role(get_current_clinic_id(), 'super_admin'::user_role)
  );

CREATE POLICY doctor_working_hours_insert ON doctor_working_hours
  FOR INSERT WITH CHECK (
    COALESCE(clinic_id, (SELECT clinic_id FROM doctors WHERE id = doctor_id)) = get_current_clinic_id()
    AND user_has_any_role(get_current_clinic_id(), ARRAY['owner'::user_role, 'manager'::user_role, 'doctor'::user_role, 'super_admin'::user_role])
  );

CREATE POLICY doctor_working_hours_update ON doctor_working_hours
  FOR UPDATE USING (
    COALESCE(clinic_id, (SELECT clinic_id FROM doctors WHERE id = doctor_id)) = get_current_clinic_id()
    AND user_has_any_role(get_current_clinic_id(), ARRAY['owner'::user_role, 'manager'::user_role, 'doctor'::user_role, 'super_admin'::user_role])
  );

CREATE POLICY doctor_working_hours_delete ON doctor_working_hours
  FOR DELETE USING (
    COALESCE(clinic_id, (SELECT clinic_id FROM doctors WHERE id = doctor_id)) = get_current_clinic_id()
    AND user_has_any_role(get_current_clinic_id(), ARRAY['owner'::user_role, 'manager'::user_role, 'super_admin'::user_role])
  );

CREATE POLICY doctor_working_hours_public_read ON doctor_working_hours
  FOR SELECT USING (
    (doctor_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM doctors d JOIN clinics c ON c.id = d.clinic_id
      WHERE d.id = doctor_id AND d.is_public = TRUE AND c.is_published = TRUE AND c.deleted_at IS NULL
    ))
    OR (doctor_id IS NULL AND EXISTS (
      SELECT 1 FROM clinics c
      WHERE c.id = clinic_id AND c.is_published = TRUE AND c.deleted_at IS NULL
    ))
  );

ALTER TABLE doctor_breaks
  ADD COLUMN IF NOT EXISTS clinic_id UUID REFERENCES clinics(id) ON DELETE CASCADE;

UPDATE doctor_breaks db
SET clinic_id = d.clinic_id
FROM doctors d
WHERE db.doctor_id = d.id AND db.clinic_id IS NULL;

-- =============================================
-- 3. WAITLIST UPDATED_AT & NOTES
-- =============================================
ALTER TABLE waitlist
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

DROP TRIGGER IF EXISTS trg_waitlist_updated_at ON waitlist;
CREATE TRIGGER trg_waitlist_updated_at BEFORE UPDATE ON waitlist
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =============================================
-- 4. NOTIFICATIONS READ TRACKING & UPDATE POLICY
-- =============================================
ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS is_read BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_notifications_clinic_unread
  ON notifications (clinic_id, is_read, created_at DESC);

DROP POLICY IF EXISTS notifications_update ON notifications;
CREATE POLICY notifications_update ON notifications
  FOR UPDATE USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin'::user_role)
  );

-- =============================================
-- 5. CLINIC INVITATIONS TABLE (ONBOARDING & TEAM)
-- =============================================
CREATE TABLE IF NOT EXISTS clinic_invitations (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id    UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  email        TEXT NOT NULL,
  role         user_role NOT NULL DEFAULT 'receptionist',
  token        TEXT UNIQUE NOT NULL DEFAULT encode(gen_random_bytes(24), 'hex'),
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'expired', 'revoked')),
  invited_by   UUID REFERENCES users(id) ON DELETE SET NULL,
  expires_at   TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '7 days'),
  accepted_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_clinic_invitations_clinic ON clinic_invitations (clinic_id, status);
CREATE INDEX IF NOT EXISTS idx_clinic_invitations_email ON clinic_invitations (LOWER(email));

DROP TRIGGER IF EXISTS trg_clinic_invitations_updated_at ON clinic_invitations;
CREATE TRIGGER trg_clinic_invitations_updated_at BEFORE UPDATE ON clinic_invitations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

ALTER TABLE clinic_invitations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS clinic_invitations_select ON clinic_invitations;
CREATE POLICY clinic_invitations_select ON clinic_invitations
  FOR SELECT USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin'::user_role)
  );

DROP POLICY IF EXISTS clinic_invitations_manage ON clinic_invitations;
CREATE POLICY clinic_invitations_manage ON clinic_invitations
  FOR ALL USING (
    clinic_id = get_current_clinic_id()
    AND user_has_any_role(clinic_id, ARRAY['owner'::user_role, 'manager'::user_role, 'super_admin'::user_role])
  )
  WITH CHECK (
    clinic_id = get_current_clinic_id()
    AND user_has_any_role(clinic_id, ARRAY['owner'::user_role, 'manager'::user_role, 'super_admin'::user_role])
  );

-- =============================================
-- 6. MARKETING CONTACT LEADS
-- =============================================
CREATE TABLE IF NOT EXISTS marketing_leads (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  email       TEXT NOT NULL,
  clinic_name TEXT,
  phone       TEXT,
  message     TEXT NOT NULL,
  source      TEXT NOT NULL DEFAULT 'marketing_contact',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE marketing_leads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS marketing_leads_admin_select ON marketing_leads;
CREATE POLICY marketing_leads_admin_select ON marketing_leads
  FOR SELECT USING (is_platform_staff());

-- =============================================
-- 7. SUPABASE REALTIME PUBLICATIONS
-- =============================================
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['notifications', 'messages', 'conversations', 'appointments', 'waitlist']
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I', tbl);
    EXCEPTION
      WHEN duplicate_object THEN NULL;
      WHEN undefined_object THEN NULL;
    END;
  END LOOP;
END $$;
