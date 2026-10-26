-- COS Database: P0 RLS Fixes and Policy Hardening
-- Fixes confirmed gaps in row-level security enforcement.

-- =============================================
-- PART 1: ENABLE RLS ON MISSING TABLES
-- =============================================

-- Users table: contains email, phone, display_name
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

CREATE POLICY users_select ON users
  FOR SELECT USING (
    auth.uid() = id
    OR is_platform_staff()
  );

CREATE POLICY users_update ON users
  FOR UPDATE USING (
    auth.uid() = id
    OR is_platform_staff()
  );

-- clinic_users: maps users to clinics with roles
ALTER TABLE clinic_users ENABLE ROW LEVEL SECURITY;

CREATE POLICY clinic_users_select ON clinic_users
  FOR SELECT USING (
    auth.uid() = user_id
    OR is_platform_staff()
  );

CREATE POLICY clinic_users_insert ON clinic_users
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    OR is_platform_staff()
  );

CREATE POLICY clinic_users_update ON clinic_users
  FOR UPDATE USING (
    auth.uid() = user_id
    OR is_platform_staff()
  );

-- RBAC reference tables: platform-level reference data
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY roles_select ON roles FOR SELECT USING (true);
CREATE POLICY permissions_select ON permissions FOR SELECT USING (true);
CREATE POLICY role_permissions_select ON role_permissions FOR SELECT USING (true);

-- organizations: platform-level, readable by all staff
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;

CREATE POLICY organizations_select ON organizations
  FOR SELECT USING (is_platform_staff() OR true);

-- appointment_sequences: clinic-level
ALTER TABLE appointment_sequences ENABLE ROW LEVEL SECURITY;

CREATE POLICY appointment_sequences_select ON appointment_sequences
  FOR SELECT USING (
    clinic_id = get_current_clinic_id()
    OR is_platform_staff()
  );

CREATE POLICY appointment_sequences_insert ON appointment_sequences
  FOR INSERT WITH CHECK (
    clinic_id = get_current_clinic_id()
    OR is_platform_staff()
  );

-- booking_idempotency: prevents duplicate public bookings
ALTER TABLE booking_idempotency ENABLE ROW LEVEL SECURITY;

CREATE POLICY booking_idempotency_select ON booking_idempotency
  FOR SELECT USING (
    clinic_id = get_current_clinic_id()
    OR is_platform_staff()
  );

CREATE POLICY booking_idempotency_insert ON booking_idempotency
  FOR INSERT WITH CHECK (
    clinic_id = get_current_clinic_id()
    OR is_platform_staff()
  );

-- reviews: patient reviews of completed appointments
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY reviews_select ON reviews
  FOR SELECT USING (
    status = 'approved'
    OR patient_id IN (SELECT id FROM patients WHERE auth_uid = auth.uid())
    OR clinic_id IN (SELECT clinic_id FROM clinic_users WHERE user_id = auth.uid() AND status = 'active')
    OR is_platform_staff()
  );

CREATE POLICY reviews_insert ON reviews
  FOR INSERT WITH CHECK (
    patient_id IN (SELECT id FROM patients WHERE auth_uid = auth.uid())
    OR is_platform_staff()
  );

CREATE POLICY reviews_update ON reviews
  FOR UPDATE USING (
    patient_id IN (SELECT id FROM patients WHERE auth_uid = auth.uid())
    OR is_platform_staff()
  );

-- booking_events: analytics funnel events
ALTER TABLE booking_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY booking_events_select ON booking_events
  FOR SELECT USING (
    clinic_id = get_current_clinic_id()
    OR is_platform_staff()
  );

CREATE POLICY booking_events_insert ON booking_events
  FOR INSERT WITH CHECK (
    clinic_id = get_current_clinic_id()
    OR is_platform_staff()
  );

-- data_deletion_requests: GDPR-style deletion requests
ALTER TABLE data_deletion_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY data_deletion_requests_select ON data_deletion_requests
  FOR SELECT USING (
    patient_id IN (SELECT id FROM patients WHERE auth_uid = auth.uid())
    OR is_platform_staff()
  );

-- =============================================
-- PART 2: HARDEN platform_events INSERT POLICY
-- =============================================

DROP POLICY IF EXISTS platform_events_insert ON platform_events;

CREATE POLICY platform_events_insert ON platform_events
  FOR INSERT WITH CHECK (
    is_platform_staff()
  );

-- =============================================
-- PART 3: VERIFY is_platform_staff FUNCTION EXISTS
-- =============================================
-- The function is defined in 00019_billing_saas.sql.
-- If it does not exist, create it here:

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'is_platform_staff') THEN
    CREATE OR REPLACE FUNCTION is_platform_staff()
    RETURNS BOOLEAN LANGUAGE SQL STABLE AS $function$
      SELECT EXISTS (
        SELECT 1 FROM clinic_users cu
        WHERE cu.user_id = auth.uid()
          AND cu.status = 'active'
          AND cu.role IN ('super_admin'::user_role, 'support'::user_role)
      );
    $function$;
  END IF;
END $$;
