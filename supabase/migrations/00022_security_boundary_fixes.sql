-- COS Database: follow-up security boundary fixes.
-- This migration replaces permissive historical policies instead of rewriting
-- already-applied migration history.

-- Patients may update only their own appointment while retaining the patient
-- record's clinic. Referenced doctor and service rows must belong to that clinic.
CREATE OR REPLACE FUNCTION private.appointment_references_match_clinic(
  p_patient_id UUID,
  p_clinic_id UUID,
  p_doctor_id UUID,
  p_service_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = off
AS $$
  SELECT EXISTS (
      SELECT 1 FROM public.patients AS p
      WHERE p.id = p_patient_id AND p.clinic_id = p_clinic_id
    )
    AND EXISTS (
      SELECT 1 FROM public.doctors AS d
      WHERE d.id = p_doctor_id AND d.clinic_id = p_clinic_id
    )
    AND EXISTS (
      SELECT 1 FROM public.services AS s
      WHERE s.id = p_service_id AND s.clinic_id = p_clinic_id
    );
$$;
ALTER FUNCTION private.appointment_references_match_clinic(UUID, UUID, UUID, UUID)
  OWNER TO postgres;
REVOKE ALL ON FUNCTION private.appointment_references_match_clinic(UUID, UUID, UUID, UUID)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.appointment_references_match_clinic(UUID, UUID, UUID, UUID)
  TO authenticated;

CREATE OR REPLACE FUNCTION private.patient_appointment_matches_clinic(
  p_patient_id UUID,
  p_clinic_id UUID,
  p_doctor_id UUID,
  p_service_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = off
AS $$
  SELECT EXISTS (
      SELECT 1
      FROM public.patients AS p
      WHERE p.id = p_patient_id
        AND p.auth_uid = auth.uid()
        AND p.clinic_id = p_clinic_id
        AND p.deleted_at IS NULL
    )
    AND EXISTS (
      SELECT 1
      FROM public.doctors AS d
      WHERE d.id = p_doctor_id
        AND d.clinic_id = p_clinic_id
    )
    AND EXISTS (
      SELECT 1
      FROM public.services AS s
      WHERE s.id = p_service_id
        AND s.clinic_id = p_clinic_id
    );
$$;
ALTER FUNCTION private.patient_appointment_matches_clinic(UUID, UUID, UUID, UUID)
  OWNER TO postgres;
REVOKE ALL ON FUNCTION private.patient_appointment_matches_clinic(UUID, UUID, UUID, UUID)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.patient_appointment_matches_clinic(UUID, UUID, UUID, UUID)
  TO authenticated;

CREATE OR REPLACE FUNCTION private.is_current_doctor(p_doctor_id UUID, p_clinic_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = off
AS $$
  SELECT private.user_has_role(p_clinic_id, 'doctor'::public.user_role)
    AND EXISTS (
      SELECT 1
      FROM public.doctors AS d
      WHERE d.id = p_doctor_id
        AND d.clinic_id = p_clinic_id
        AND d.user_id = private.get_current_user_id()
    );
$$;
ALTER FUNCTION private.is_current_doctor(UUID, UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.is_current_doctor(UUID, UUID)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_current_doctor(UUID, UUID)
  TO authenticated;

DROP POLICY IF EXISTS appointments_patient_update ON public.appointments;

CREATE POLICY appointments_patient_update ON public.appointments
  FOR UPDATE TO authenticated
  USING (
    deleted_at IS NULL
    AND status IN ('pending', 'confirmed')
    AND private.patient_appointment_matches_clinic(
      patient_id, clinic_id, doctor_id, service_id
    )
  )
  WITH CHECK (
    deleted_at IS NULL
    AND status IN ('pending', 'confirmed')
    AND private.patient_appointment_matches_clinic(
      patient_id, clinic_id, doctor_id, service_id
    )
  );

-- Replace all historical insert/update policies so no permissive policy can
-- bypass same-clinic patient/doctor/service consistency.
DROP POLICY IF EXISTS appointments_insert_policy ON public.appointments;
DROP POLICY IF EXISTS appointments_insert ON public.appointments;
DROP POLICY IF EXISTS appointments_update_owner_manager ON public.appointments;
DROP POLICY IF EXISTS appointments_update_doctor ON public.appointments;
DROP POLICY IF EXISTS appointments_update_receptionist ON public.appointments;

CREATE POLICY appointments_insert ON public.appointments
  FOR INSERT TO authenticated
  WITH CHECK (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_any_role(
      clinic_id,
      ARRAY[
        'owner'::public.user_role,
        'manager'::public.user_role,
        'receptionist'::public.user_role,
        'super_admin'::public.user_role
      ]
    )
    AND private.appointment_references_match_clinic(
      patient_id, clinic_id, doctor_id, service_id
    )
  );

CREATE POLICY appointments_update_owner_manager ON public.appointments
  FOR UPDATE TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_any_role(
      clinic_id,
      ARRAY[
        'owner'::public.user_role,
        'manager'::public.user_role,
        'super_admin'::public.user_role
      ]
    )
  )
  WITH CHECK (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_any_role(
      clinic_id,
      ARRAY[
        'owner'::public.user_role,
        'manager'::public.user_role,
        'super_admin'::public.user_role
      ]
    )
    AND private.appointment_references_match_clinic(
      patient_id, clinic_id, doctor_id, service_id
    )
  );

CREATE POLICY appointments_update_doctor ON public.appointments
  FOR UPDATE TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    AND private.is_current_doctor(doctor_id, clinic_id)
  )
  WITH CHECK (
    clinic_id = public.get_current_clinic_id()
    AND private.is_current_doctor(doctor_id, clinic_id)
    AND private.appointment_references_match_clinic(
      patient_id, clinic_id, doctor_id, service_id
    )
  );

CREATE POLICY appointments_update_receptionist ON public.appointments
  FOR UPDATE TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_role(clinic_id, 'receptionist'::public.user_role)
  )
  WITH CHECK (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_role(clinic_id, 'receptionist'::public.user_role)
    AND private.appointment_references_match_clinic(
      patient_id, clinic_id, doctor_id, service_id
    )
  );

-- Authenticated clinic members cannot move patient rows between clinics or
-- link an arbitrary Auth identity to a patient record. The service-role
-- patient-account flow remains the controlled linking path.
CREATE OR REPLACE FUNCTION private.protect_patient_tenant_and_identity()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    IF TG_OP = 'INSERT' AND NEW.auth_uid IS NOT NULL THEN
      RAISE EXCEPTION 'Only the controlled patient-account flow may link an Auth identity';
    END IF;

    IF TG_OP = 'UPDATE' AND (
      NEW.clinic_id IS DISTINCT FROM OLD.clinic_id
      OR NEW.auth_uid IS DISTINCT FROM OLD.auth_uid
    ) THEN
      RAISE EXCEPTION 'Authenticated clinic users cannot reassign patient ownership';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

ALTER FUNCTION private.protect_patient_tenant_and_identity() OWNER TO postgres;
REVOKE ALL ON FUNCTION private.protect_patient_tenant_and_identity()
  FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS patients_prevent_clinic_reassignment ON public.patients;
CREATE TRIGGER patients_prevent_clinic_reassignment
  BEFORE UPDATE OF clinic_id, auth_uid ON public.patients
  FOR EACH ROW
  EXECUTE FUNCTION private.protect_patient_tenant_and_identity();

DROP TRIGGER IF EXISTS patients_prevent_auth_link_insert ON public.patients;
CREATE TRIGGER patients_prevent_auth_link_insert
  BEFORE INSERT ON public.patients
  FOR EACH ROW
  EXECUTE FUNCTION private.protect_patient_tenant_and_identity();

-- Replace clinic-wide patient CRUD with role-appropriate operations. In
-- particular, receptionists no longer receive row-level SELECT access to
-- sensitive patient fields through this base table.
DROP POLICY IF EXISTS patients_tenant_isolation ON public.patients;
DROP POLICY IF EXISTS patients_clinic_select ON public.patients;
DROP POLICY IF EXISTS patients_clinic_insert ON public.patients;
DROP POLICY IF EXISTS patients_clinic_update ON public.patients;
DROP POLICY IF EXISTS patients_clinic_delete ON public.patients;

CREATE POLICY patients_clinic_select ON public.patients
  FOR SELECT TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_any_role(
      clinic_id,
      ARRAY[
        'owner'::public.user_role,
        'manager'::public.user_role,
        'doctor'::public.user_role,
        'nurse'::public.user_role,
        'super_admin'::public.user_role
      ]
    )
  );

CREATE POLICY patients_clinic_insert ON public.patients
  FOR INSERT TO authenticated
  WITH CHECK (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_any_role(
      clinic_id,
      ARRAY[
        'owner'::public.user_role,
        'manager'::public.user_role,
        'receptionist'::public.user_role,
        'doctor'::public.user_role,
        'nurse'::public.user_role,
        'super_admin'::public.user_role
      ]
    )
  );

CREATE POLICY patients_clinic_update ON public.patients
  FOR UPDATE TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_any_role(
      clinic_id,
      ARRAY[
        'owner'::public.user_role,
        'manager'::public.user_role,
        'receptionist'::public.user_role,
        'doctor'::public.user_role,
        'nurse'::public.user_role,
        'super_admin'::public.user_role
      ]
    )
  )
  WITH CHECK (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_any_role(
      clinic_id,
      ARRAY[
        'owner'::public.user_role,
        'manager'::public.user_role,
        'receptionist'::public.user_role,
        'doctor'::public.user_role,
        'nurse'::public.user_role,
        'super_admin'::public.user_role
      ]
    )
  );

CREATE POLICY patients_clinic_delete ON public.patients
  FOR DELETE TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_any_role(
      clinic_id,
      ARRAY[
        'owner'::public.user_role,
        'manager'::public.user_role,
        'super_admin'::public.user_role
      ]
    )
  );

DROP POLICY IF EXISTS patients_self_update ON public.patients;
CREATE POLICY patients_self_update ON public.patients
  FOR UPDATE TO authenticated
  USING (auth_uid = auth.uid() AND deleted_at IS NULL)
  WITH CHECK (auth_uid = auth.uid() AND deleted_at IS NULL);

-- Replace the broad doctors FOR ALL policy with scoped clinic operations.
DROP POLICY IF EXISTS doctors_tenant_isolation ON public.doctors;
DROP POLICY IF EXISTS doctors_soft_delete_policy ON public.doctors;
DROP POLICY IF EXISTS doctors_clinic_select ON public.doctors;
DROP POLICY IF EXISTS doctors_clinic_insert ON public.doctors;
DROP POLICY IF EXISTS doctors_clinic_update ON public.doctors;

CREATE POLICY doctors_clinic_select ON public.doctors
  FOR SELECT TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_any_role(
      clinic_id,
      ARRAY[
        'owner'::public.user_role,
        'manager'::public.user_role,
        'doctor'::public.user_role,
        'nurse'::public.user_role,
        'receptionist'::public.user_role,
        'super_admin'::public.user_role
      ]
    )
  );

CREATE POLICY doctors_clinic_insert ON public.doctors
  FOR INSERT TO authenticated
  WITH CHECK (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_any_role(
      clinic_id,
      ARRAY[
        'owner'::public.user_role,
        'manager'::public.user_role,
        'super_admin'::public.user_role
      ]
    )
  );

CREATE POLICY doctors_clinic_update ON public.doctors
  FOR UPDATE TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_any_role(
      clinic_id,
      ARRAY[
        'owner'::public.user_role,
        'manager'::public.user_role,
        'super_admin'::public.user_role
      ]
    )
  )
  WITH CHECK (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_any_role(
      clinic_id,
      ARRAY[
        'owner'::public.user_role,
        'manager'::public.user_role,
        'super_admin'::public.user_role
      ]
    )
  );

-- Only owner/manager/platform-admin roles may read private classifications;
-- doctors may read records assigned to their own internal doctor identity.
DROP POLICY IF EXISTS medical_records_sensitive_access ON public.medical_records;
CREATE POLICY medical_records_sensitive_access ON public.medical_records
  FOR SELECT TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    AND (
      classification = 'public'::public.data_classification
      OR private.user_has_any_role(
        clinic_id,
        ARRAY[
          'owner'::public.user_role,
          'manager'::public.user_role,
          'super_admin'::public.user_role
        ]
      )
      OR private.is_current_doctor(doctor_id, clinic_id)
    )
  );

-- Patient reviews remain pending until a clinic owner/manager or platform
-- staff member moderates them.
DROP POLICY IF EXISTS reviews_patient_insert ON public.reviews;
DROP POLICY IF EXISTS reviews_insert ON public.reviews;
DROP POLICY IF EXISTS reviews_update ON public.reviews;
DROP POLICY IF EXISTS reviews_patient_update ON public.reviews;

CREATE POLICY reviews_patient_insert ON public.reviews
  FOR INSERT TO authenticated
  WITH CHECK (
    status = 'pending'
    AND EXISTS (
      SELECT 1
      FROM public.patients AS p
      WHERE p.id = reviews.patient_id
        AND p.auth_uid = auth.uid()
        AND p.clinic_id = reviews.clinic_id
        AND p.deleted_at IS NULL
    )
  );

CREATE POLICY reviews_insert_platform_staff ON public.reviews
  FOR INSERT TO authenticated
  WITH CHECK (private.is_platform_staff());

CREATE POLICY reviews_update ON public.reviews
  FOR UPDATE TO authenticated
  USING (
    private.is_platform_staff()
    OR (
      clinic_id = public.get_current_clinic_id()
      AND private.user_has_any_role(
        clinic_id,
        ARRAY['owner'::public.user_role, 'manager'::public.user_role]
      )
    )
    OR (
      status = 'pending'
      AND EXISTS (
        SELECT 1
        FROM public.patients AS p
        WHERE p.id = reviews.patient_id
          AND p.auth_uid = auth.uid()
          AND p.clinic_id = reviews.clinic_id
          AND p.deleted_at IS NULL
      )
    )
  )
  WITH CHECK (
    private.is_platform_staff()
    OR (
      clinic_id = public.get_current_clinic_id()
      AND private.user_has_any_role(
        clinic_id,
        ARRAY['owner'::public.user_role, 'manager'::public.user_role]
      )
    )
    OR (
      status = 'pending'
      AND EXISTS (
        SELECT 1
        FROM public.patients AS p
        WHERE p.id = reviews.patient_id
          AND p.auth_uid = auth.uid()
          AND p.clinic_id = reviews.clinic_id
          AND p.deleted_at IS NULL
      )
    )
  );

-- Counter writes are limited to trusted service-side execution and positive
-- increments. The definer's search path and owner are pinned explicitly.
CREATE OR REPLACE FUNCTION public.increment_usage_counter(
  p_clinic_id UUID,
  p_counter_type public.usage_counter_type,
  p_quantity BIGINT DEFAULT 1
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = off
AS $$
DECLARE
  v_period_start DATE;
  v_period_end DATE;
BEGIN
  IF p_clinic_id IS NULL OR p_counter_type IS NULL
    OR p_quantity IS NULL OR p_quantity <= 0
  THEN
    RAISE EXCEPTION 'Usage counter increments require a clinic, counter type, and positive quantity'
      USING ERRCODE = '22023';
  END IF;

  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Usage counters may only be changed by the service role'
      USING ERRCODE = '42501';
  END IF;

  v_period_start := pg_catalog.date_trunc('month', pg_catalog.now())::DATE;
  v_period_end := (pg_catalog.date_trunc('month', pg_catalog.now()) + INTERVAL '1 month')::DATE;

  INSERT INTO public.usage_counters (
    clinic_id, counter_type, period_start, period_end, quantity
  )
  VALUES (
    p_clinic_id, p_counter_type, v_period_start, v_period_end, p_quantity
  )
  ON CONFLICT (clinic_id, counter_type, period_start)
  DO UPDATE SET
    quantity = public.usage_counters.quantity + EXCLUDED.quantity,
    updated_at = pg_catalog.now();
END;
$$;

ALTER FUNCTION public.increment_usage_counter(UUID, public.usage_counter_type, BIGINT)
  OWNER TO postgres;
REVOKE ALL ON FUNCTION public.increment_usage_counter(UUID, public.usage_counter_type, BIGINT)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.increment_usage_counter(UUID, public.usage_counter_type, BIGINT)
  TO service_role;
