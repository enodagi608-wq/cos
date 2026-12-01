-- Allow authorized doctors (scoped to clinic & assigned patients) to insert/update
-- chronic conditions and allergies in public.patient_profiles, while keeping
-- clinical medical history strictly isolated from receptionists and unrelated clinics.
BEGIN;

DROP TRIGGER IF EXISTS trg_patient_profiles_updated_at ON public.patient_profiles;
CREATE TRIGGER trg_patient_profiles_updated_at BEFORE UPDATE ON public.patient_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

GRANT SELECT, INSERT, UPDATE ON TABLE public.patient_profiles TO authenticated;

DROP POLICY IF EXISTS patient_profiles_sensitive_access ON public.patient_profiles;
CREATE POLICY patient_profiles_sensitive_access ON public.patient_profiles
  FOR SELECT TO authenticated
  USING (
    patient_id IN (
      SELECT patient.id FROM public.patients AS patient
      WHERE patient.clinic_id = public.get_current_clinic_id()
        AND patient.deleted_at IS NULL
    )
    AND (
      private.user_has_any_role(
        public.get_current_clinic_id(),
        ARRAY['owner'::public.user_role, 'manager'::public.user_role, 'nurse'::public.user_role, 'super_admin'::public.user_role]
      )
      OR (
        private.user_has_role(public.get_current_clinic_id(), 'doctor'::public.user_role)
        AND private.doctor_can_access_patient(patient_id, public.get_current_clinic_id())
      )
    )
  );

DROP POLICY IF EXISTS patient_profiles_doctor_insert ON public.patient_profiles;
CREATE POLICY patient_profiles_doctor_insert ON public.patient_profiles
  FOR INSERT TO authenticated
  WITH CHECK (
    patient_id IN (
      SELECT patient.id FROM public.patients AS patient
      WHERE patient.clinic_id = public.get_current_clinic_id()
        AND patient.deleted_at IS NULL
    )
    AND (
      private.user_has_role(public.get_current_clinic_id(), 'super_admin'::public.user_role)
      OR (
        private.user_has_role(public.get_current_clinic_id(), 'doctor'::public.user_role)
        AND private.doctor_can_access_patient(patient_id, public.get_current_clinic_id())
      )
    )
  );

DROP POLICY IF EXISTS patient_profiles_doctor_update ON public.patient_profiles;
CREATE POLICY patient_profiles_doctor_update ON public.patient_profiles
  FOR UPDATE TO authenticated
  USING (
    patient_id IN (
      SELECT patient.id FROM public.patients AS patient
      WHERE patient.clinic_id = public.get_current_clinic_id()
        AND patient.deleted_at IS NULL
    )
    AND (
      private.user_has_role(public.get_current_clinic_id(), 'super_admin'::public.user_role)
      OR (
        private.user_has_role(public.get_current_clinic_id(), 'doctor'::public.user_role)
        AND private.doctor_can_access_patient(patient_id, public.get_current_clinic_id())
      )
    )
  )
  WITH CHECK (
    patient_id IN (
      SELECT patient.id FROM public.patients AS patient
      WHERE patient.clinic_id = public.get_current_clinic_id()
        AND patient.deleted_at IS NULL
    )
    AND (
      private.user_has_role(public.get_current_clinic_id(), 'super_admin'::public.user_role)
      OR (
        private.user_has_role(public.get_current_clinic_id(), 'doctor'::public.user_role)
        AND private.doctor_can_access_patient(patient_id, public.get_current_clinic_id())
      )
    )
  );

COMMIT;
