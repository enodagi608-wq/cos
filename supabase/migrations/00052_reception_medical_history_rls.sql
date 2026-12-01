-- Extend patient_profiles RLS so receptionists in the same active clinic
-- can view and manage patient chronic conditions and allergies alongside doctors,
-- while clinical encounters, diagnoses, prescriptions, and files remain restricted.
BEGIN;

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
        ARRAY['owner'::public.user_role, 'manager'::public.user_role, 'nurse'::public.user_role, 'receptionist'::public.user_role, 'super_admin'::public.user_role]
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
      private.user_has_any_role(
        public.get_current_clinic_id(),
        ARRAY['receptionist'::public.user_role, 'super_admin'::public.user_role]
      )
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
      private.user_has_any_role(
        public.get_current_clinic_id(),
        ARRAY['receptionist'::public.user_role, 'super_admin'::public.user_role]
      )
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
      private.user_has_any_role(
        public.get_current_clinic_id(),
        ARRAY['receptionist'::public.user_role, 'super_admin'::public.user_role]
      )
      OR (
        private.user_has_role(public.get_current_clinic_id(), 'doctor'::public.user_role)
        AND private.doctor_can_access_patient(patient_id, public.get_current_clinic_id())
      )
    )
  );

COMMIT;
