-- COS Database: Row-Level Security Policies

-- Enable RLS on all business tables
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
ALTER TABLE doctor_working_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE doctor_breaks ENABLE ROW LEVEL SECURITY;
ALTER TABLE doctor_holidays ENABLE ROW LEVEL SECURITY;

-- Helper: get current user's active clinic
CREATE OR REPLACE FUNCTION get_current_clinic_id()
RETURNS UUID LANGUAGE SQL STABLE AS $$
  SELECT clinic_id FROM clinic_users
  WHERE user_id = auth.uid() AND status = 'active'
  LIMIT 1;
$$;

-- Helper: check if user has a specific role in a clinic
CREATE OR REPLACE FUNCTION user_has_role(p_clinic_id UUID, p_role user_role)
RETURNS BOOLEAN LANGUAGE SQL STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM clinic_users
    WHERE clinic_id = p_clinic_id
      AND user_id = auth.uid()
      AND role = p_role
      AND status = 'active'
  );
$$;

-- Helper: check if user has any of the specified roles
CREATE OR REPLACE FUNCTION user_has_any_role(p_clinic_id UUID, p_roles user_role[])
RETURNS BOOLEAN LANGUAGE SQL STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM clinic_users
    WHERE clinic_id = p_clinic_id
      AND user_id = auth.uid()
      AND role = ANY(p_roles)
      AND status = 'active'
  );
$$;

-- =============================================
-- TENANT ISOLATION POLICIES
-- =============================================

-- Clinics: users see only their own clinic
CREATE POLICY clinics_tenant_isolation ON clinics
  FOR ALL USING (
    id = get_current_clinic_id()
    OR user_has_role(id, 'super_admin'::user_role)
  );

-- Appointments: tenant isolation
CREATE POLICY appointments_tenant_isolation ON appointments
  FOR ALL USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin'::user_role)
  );

-- Doctors: tenant isolation
CREATE POLICY doctors_tenant_isolation ON doctors
  FOR ALL USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin'::user_role)
  );

-- Patients: tenant isolation
CREATE POLICY patients_tenant_isolation ON patients
  FOR ALL USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin'::user_role)
  );

-- Services: tenant isolation
CREATE POLICY services_tenant_isolation ON services
  FOR ALL USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin'::user_role)
  );

-- Working hours: tenant isolation
CREATE POLICY working_hours_tenant_isolation ON working_hours
  FOR ALL USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin'::user_role)
  );

-- Holidays: tenant isolation
CREATE POLICY holidays_tenant_isolation ON holidays
  FOR ALL USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin'::user_role)
  );

-- Notifications: tenant isolation
CREATE POLICY notifications_tenant_isolation ON notifications
  FOR ALL USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin'::user_role)
  );

-- Conversations: tenant isolation
CREATE POLICY conversations_tenant_isolation ON conversations
  FOR ALL USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin'::user_role)
  );

-- Messages: tenant isolation via conversation
CREATE POLICY messages_tenant_isolation ON messages
  FOR ALL USING (
    conversation_id IN (
      SELECT id FROM conversations WHERE clinic_id = get_current_clinic_id()
    )
    OR user_has_role(get_current_clinic_id(), 'super_admin'::user_role)
  );

-- Subscriptions: tenant isolation
CREATE POLICY subscriptions_tenant_isolation ON subscriptions
  FOR ALL USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin'::user_role)
  );

-- =============================================
-- SENSITIVE DATA POLICIES
-- =============================================

-- Medical records: only owner, manager, treating doctor, or super_admin
CREATE POLICY medical_records_sensitive_access ON medical_records
  FOR SELECT USING (
    clinic_id = get_current_clinic_id()
    AND (
      classification IS DISTINCT FROM 'sensitive'
      OR user_has_any_role(clinic_id, ARRAY['owner'::user_role, 'manager'::user_role, 'super_admin'::user_role])
      OR doctor_id = (SELECT id FROM doctors WHERE user_id = auth.uid() LIMIT 1)
    )
  );

-- Patient profiles: owner, manager, doctor only
CREATE POLICY patient_profiles_sensitive_access ON patient_profiles
  FOR SELECT USING (
    patient_id IN (SELECT id FROM patients WHERE clinic_id = get_current_clinic_id())
    AND user_has_any_role(get_current_clinic_id(), ARRAY['owner'::user_role, 'manager'::user_role, 'doctor'::user_role, 'super_admin'::user_role])
  );

-- =============================================
-- ROLE-BASED INSERT/UPDATE/DELETE POLICIES
-- =============================================

-- Only owner, manager, receptionist can create appointments
CREATE POLICY appointments_insert_policy ON appointments
  FOR INSERT WITH CHECK (
    clinic_id = get_current_clinic_id()
    AND user_has_any_role(clinic_id, ARRAY['owner'::user_role, 'manager'::user_role, 'receptionist'::user_role, 'super_admin'::user_role])
  );

-- Only owner, manager can soft-delete doctors
CREATE POLICY doctors_soft_delete_policy ON doctors
  FOR UPDATE USING (
    clinic_id = get_current_clinic_id()
    AND user_has_any_role(clinic_id, ARRAY['owner'::user_role, 'manager'::user_role, 'super_admin'::user_role])
  );

-- Data access logs: anyone can INSERT (append-only), only admin can SELECT
CREATE POLICY data_access_logs_insert ON data_access_logs
  FOR INSERT WITH CHECK (true);

CREATE POLICY data_access_logs_select ON data_access_logs
  FOR SELECT USING (
    clinic_id = get_current_clinic_id()
    AND user_has_any_role(clinic_id, ARRAY['owner'::user_role, 'manager'::user_role, 'super_admin'::user_role])
  );
