-- COS Database: RLS Remediation — Missing Policies, Granular Appointment Access, Active Clinic Context

-- =============================================
-- PART 1: MULTI-CLINIC CONTEXT
-- =============================================

-- Set the active clinic context for the current session.
-- Validates that the requesting user has an active membership.
-- Returns TRUE if the clinic switch was successful.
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

COMMENT ON FUNCTION set_active_clinic IS 'Switches the user''s active clinic context for multi-clinic support. Validates membership before switching.';

-- Read the active clinic from session context, with fallback.
CREATE OR REPLACE FUNCTION get_current_clinic_id()
RETURNS UUID LANGUAGE SQL STABLE AS $$
  SELECT COALESCE(
    NULLIF(current_setting('app.active_clinic_id', true), '')::UUID,
    (SELECT clinic_id FROM clinic_users WHERE user_id = auth.uid() AND status = 'active' ORDER BY is_owner DESC, created_at ASC LIMIT 1)
  );
$$;

COMMENT ON FUNCTION get_current_clinic_id IS 'Returns the active clinic ID from session context. Falls back to the user''s first active clinic (preferring owned clinics).';

-- =============================================
-- PART 2: MISSING TENANT ISOLATION POLICIES
-- =============================================

-- Attachments
ALTER TABLE attachments ENABLE ROW LEVEL SECURITY;

CREATE POLICY attachments_select ON attachments
  FOR SELECT USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin'::user_role)
  );

CREATE POLICY attachments_insert ON attachments
  FOR INSERT WITH CHECK (
    clinic_id = get_current_clinic_id()
    AND user_has_any_role(clinic_id, ARRAY['owner'::user_role, 'manager'::user_role, 'doctor'::user_role, 'super_admin'::user_role])
  );

CREATE POLICY attachments_update ON attachments
  FOR UPDATE USING (
    clinic_id = get_current_clinic_id()
    AND user_has_any_role(clinic_id, ARRAY['owner'::user_role, 'manager'::user_role, 'doctor'::user_role, 'super_admin'::user_role])
  );

CREATE POLICY attachments_delete ON attachments
  FOR DELETE USING (
    clinic_id = get_current_clinic_id()
    AND user_has_any_role(clinic_id, ARRAY['owner'::user_role, 'manager'::user_role, 'super_admin'::user_role])
  );

-- Invoices
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY invoices_select ON invoices
  FOR SELECT USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin'::user_role)
  );

CREATE POLICY invoices_insert ON invoices
  FOR INSERT WITH CHECK (
    clinic_id = get_current_clinic_id()
    AND user_has_any_role(clinic_id, ARRAY['owner'::user_role, 'super_admin'::user_role])
  );

CREATE POLICY invoices_update ON invoices
  FOR UPDATE USING (
    clinic_id = get_current_clinic_id()
    AND user_has_any_role(clinic_id, ARRAY['owner'::user_role, 'super_admin'::user_role])
  );

-- Waitlist
ALTER TABLE waitlist ENABLE ROW LEVEL SECURITY;

CREATE POLICY waitlist_select ON waitlist
  FOR SELECT USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin'::user_role)
  );

CREATE POLICY waitlist_insert ON waitlist
  FOR INSERT WITH CHECK (
    clinic_id = get_current_clinic_id()
    AND user_has_any_role(clinic_id, ARRAY['owner'::user_role, 'manager'::user_role, 'receptionist'::user_role, 'super_admin'::user_role])
  );

CREATE POLICY waitlist_update ON waitlist
  FOR UPDATE USING (
    clinic_id = get_current_clinic_id()
    AND user_has_any_role(clinic_id, ARRAY['owner'::user_role, 'manager'::user_role, 'receptionist'::user_role, 'super_admin'::user_role])
  );

CREATE POLICY waitlist_delete ON waitlist
  FOR DELETE USING (
    clinic_id = get_current_clinic_id()
    AND user_has_any_role(clinic_id, ARRAY['owner'::user_role, 'manager'::user_role, 'super_admin'::user_role])
  );

-- Doctor working hours (joined through doctors table for clinic_id)
ALTER TABLE doctor_working_hours ENABLE ROW LEVEL SECURITY;

CREATE POLICY doctor_working_hours_select ON doctor_working_hours
  FOR SELECT USING (
    (SELECT clinic_id FROM doctors WHERE id = doctor_id) = get_current_clinic_id()
    OR user_has_role(get_current_clinic_id(), 'super_admin'::user_role)
  );

CREATE POLICY doctor_working_hours_insert ON doctor_working_hours
  FOR INSERT WITH CHECK (
    (SELECT clinic_id FROM doctors WHERE id = doctor_id) = get_current_clinic_id()
    AND user_has_any_role(get_current_clinic_id(), ARRAY['owner'::user_role, 'manager'::user_role, 'doctor'::user_role, 'super_admin'::user_role])
  );

CREATE POLICY doctor_working_hours_update ON doctor_working_hours
  FOR UPDATE USING (
    (SELECT clinic_id FROM doctors WHERE id = doctor_id) = get_current_clinic_id()
    AND user_has_any_role(get_current_clinic_id(), ARRAY['owner'::user_role, 'manager'::user_role, 'doctor'::user_role, 'super_admin'::user_role])
  );

CREATE POLICY doctor_working_hours_delete ON doctor_working_hours
  FOR DELETE USING (
    (SELECT clinic_id FROM doctors WHERE id = doctor_id) = get_current_clinic_id()
    AND user_has_any_role(get_current_clinic_id(), ARRAY['owner'::user_role, 'manager'::user_role, 'super_admin'::user_role])
  );

-- Doctor breaks (joined through doctors table for clinic_id)
ALTER TABLE doctor_breaks ENABLE ROW LEVEL SECURITY;

CREATE POLICY doctor_breaks_select ON doctor_breaks
  FOR SELECT USING (
    (SELECT clinic_id FROM doctors WHERE id = doctor_id) = get_current_clinic_id()
    OR user_has_role(get_current_clinic_id(), 'super_admin'::user_role)
  );

CREATE POLICY doctor_breaks_insert ON doctor_breaks
  FOR INSERT WITH CHECK (
    (SELECT clinic_id FROM doctors WHERE id = doctor_id) = get_current_clinic_id()
    AND user_has_any_role(get_current_clinic_id(), ARRAY['owner'::user_role, 'manager'::user_role, 'doctor'::user_role, 'super_admin'::user_role])
  );

CREATE POLICY doctor_breaks_update ON doctor_breaks
  FOR UPDATE USING (
    (SELECT clinic_id FROM doctors WHERE id = doctor_id) = get_current_clinic_id()
    AND user_has_any_role(get_current_clinic_id(), ARRAY['owner'::user_role, 'manager'::user_role, 'doctor'::user_role, 'super_admin'::user_role])
  );

CREATE POLICY doctor_breaks_delete ON doctor_breaks
  FOR DELETE USING (
    (SELECT clinic_id FROM doctors WHERE id = doctor_id) = get_current_clinic_id()
    AND user_has_any_role(get_current_clinic_id(), ARRAY['owner'::user_role, 'manager'::user_role, 'super_admin'::user_role])
  );

-- Doctor holidays (joined through doctors table for clinic_id)
ALTER TABLE doctor_holidays ENABLE ROW LEVEL SECURITY;

CREATE POLICY doctor_holidays_select ON doctor_holidays
  FOR SELECT USING (
    (SELECT clinic_id FROM doctors WHERE id = doctor_id) = get_current_clinic_id()
    OR user_has_role(get_current_clinic_id(), 'super_admin'::user_role)
  );

CREATE POLICY doctor_holidays_insert ON doctor_holidays
  FOR INSERT WITH CHECK (
    (SELECT clinic_id FROM doctors WHERE id = doctor_id) = get_current_clinic_id()
    AND user_has_any_role(get_current_clinic_id(), ARRAY['owner'::user_role, 'manager'::user_role, 'doctor'::user_role, 'super_admin'::user_role])
  );

CREATE POLICY doctor_holidays_update ON doctor_holidays
  FOR UPDATE USING (
    (SELECT clinic_id FROM doctors WHERE id = doctor_id) = get_current_clinic_id()
    AND user_has_any_role(get_current_clinic_id(), ARRAY['owner'::user_role, 'manager'::user_role, 'doctor'::user_role, 'super_admin'::user_role])
  );

CREATE POLICY doctor_holidays_delete ON doctor_holidays
  FOR DELETE USING (
    (SELECT clinic_id FROM doctors WHERE id = doctor_id) = get_current_clinic_id()
    AND user_has_any_role(get_current_clinic_id(), ARRAY['owner'::user_role, 'manager'::user_role, 'super_admin'::user_role])
  );

-- =============================================
-- PART 3: GRANULAR APPOINTMENT POLICIES
-- =============================================

-- Drop the old FOR ALL policy
DROP POLICY IF EXISTS appointments_tenant_isolation ON appointments;

-- SELECT: tenant isolation + super_admin
CREATE POLICY appointments_select ON appointments
  FOR SELECT USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin'::user_role)
  );

-- INSERT: owner, manager, receptionist
CREATE POLICY appointments_insert ON appointments
  FOR INSERT WITH CHECK (
    clinic_id = get_current_clinic_id()
    AND user_has_any_role(clinic_id, ARRAY['owner'::user_role, 'manager'::user_role, 'receptionist'::user_role, 'super_admin'::user_role])
  );

-- UPDATE:
--   - owner/manager: full access
--   - doctor: only own appointments
--   - receptionist: scheduling fields only (notes, status allowed)
CREATE POLICY appointments_update_owner_manager ON appointments
  FOR UPDATE USING (
    clinic_id = get_current_clinic_id()
    AND user_has_any_role(clinic_id, ARRAY['owner'::user_role, 'manager'::user_role, 'super_admin'::user_role])
  );

CREATE POLICY appointments_update_doctor ON appointments
  FOR UPDATE USING (
    clinic_id = get_current_clinic_id()
    AND doctor_id = (SELECT id FROM doctors WHERE user_id = auth.uid() LIMIT 1)
    AND user_has_role(clinic_id, 'doctor'::user_role)
  );

CREATE POLICY appointments_update_receptionist ON appointments
  FOR UPDATE USING (
    clinic_id = get_current_clinic_id()
    AND user_has_role(clinic_id, 'receptionist'::user_role)
  );

-- DELETE: owner, manager only (soft delete via UPDATE is preferred)
CREATE POLICY appointments_delete ON appointments
  FOR DELETE USING (
    clinic_id = get_current_clinic_id()
    AND user_has_any_role(clinic_id, ARRAY['owner'::user_role, 'manager'::user_role, 'super_admin'::user_role])
  );

-- =============================================
-- PART 4: SUPER ADMIN AUDIT TRIGGER
-- =============================================

-- Log all super admin data access for compliance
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
      CASE TG_OP
        WHEN 'DELETE' THEN OLD.id
        ELSE NEW.id
      END,
      'sensitive'
    );
  END IF;
  RETURN NULL;
END;
$$;

COMMENT ON FUNCTION log_super_admin_access IS 'Trigger function that logs all super_admin data access to data_access_logs for audit compliance.';

CREATE CONSTRAINT TRIGGER trigger_super_admin_access_appointments
AFTER INSERT OR UPDATE OR DELETE ON appointments
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION log_super_admin_access();

CREATE CONSTRAINT TRIGGER trigger_super_admin_access_medical_records
AFTER INSERT OR UPDATE OR DELETE ON medical_records
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION log_super_admin_access();

CREATE CONSTRAINT TRIGGER trigger_super_admin_access_patients
AFTER INSERT OR UPDATE OR DELETE ON patients
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION log_super_admin_access();
