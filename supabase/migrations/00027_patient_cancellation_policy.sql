-- COS Database: allow patients to cancel pending/confirmed appointments.
-- Other operational lifecycle transitions remain outside the patient policy.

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
    AND status IN ('pending', 'confirmed', 'cancelled')
    AND private.patient_appointment_matches_clinic(
      patient_id, clinic_id, doctor_id, service_id
    )
  );
