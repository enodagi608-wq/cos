-- Patient profile notes (shared front-desk & clinical view with clinic/doctor scoping)
-- and SMS notification templates + clinic setting for appointment status changes.
BEGIN;

CREATE TABLE IF NOT EXISTS public.patient_notes (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id   UUID NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  patient_id  UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  notes       TEXT NOT NULL DEFAULT '',
  updated_by  UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, patient_id)
);

CREATE INDEX IF NOT EXISTS idx_patient_notes_clinic_patient
  ON public.patient_notes (clinic_id, patient_id);

DROP TRIGGER IF EXISTS trg_patient_notes_updated_at ON public.patient_notes;
CREATE TRIGGER trg_patient_notes_updated_at BEFORE UPDATE ON public.patient_notes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.patient_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS patient_notes_select ON public.patient_notes;
CREATE POLICY patient_notes_select ON public.patient_notes
  FOR SELECT TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    AND (
      private.user_has_any_role(
        clinic_id,
        ARRAY['owner'::public.user_role, 'manager'::public.user_role, 'nurse'::public.user_role, 'receptionist'::public.user_role, 'super_admin'::public.user_role]
      )
      OR (
        private.user_has_role(clinic_id, 'doctor'::public.user_role)
        AND private.doctor_can_access_patient(patient_id, clinic_id)
      )
    )
  );

DROP POLICY IF EXISTS patient_notes_insert ON public.patient_notes;
CREATE POLICY patient_notes_insert ON public.patient_notes
  FOR INSERT TO authenticated
  WITH CHECK (
    clinic_id = public.get_current_clinic_id()
    AND EXISTS (
      SELECT 1 FROM public.patients AS p
      WHERE p.id = patient_id AND p.clinic_id = clinic_id AND p.deleted_at IS NULL
    )
    AND (
      private.user_has_any_role(
        clinic_id,
        ARRAY['owner'::public.user_role, 'manager'::public.user_role, 'nurse'::public.user_role, 'receptionist'::public.user_role, 'super_admin'::public.user_role]
      )
      OR (
        private.user_has_role(clinic_id, 'doctor'::public.user_role)
        AND private.doctor_can_access_patient(patient_id, clinic_id)
      )
    )
  );

DROP POLICY IF EXISTS patient_notes_update ON public.patient_notes;
CREATE POLICY patient_notes_update ON public.patient_notes
  FOR UPDATE TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    AND (
      private.user_has_any_role(
        clinic_id,
        ARRAY['owner'::public.user_role, 'manager'::public.user_role, 'nurse'::public.user_role, 'receptionist'::public.user_role, 'super_admin'::public.user_role]
      )
      OR (
        private.user_has_role(clinic_id, 'doctor'::public.user_role)
        AND private.doctor_can_access_patient(patient_id, clinic_id)
      )
    )
  )
  WITH CHECK (
    clinic_id = public.get_current_clinic_id()
    AND (
      private.user_has_any_role(
        clinic_id,
        ARRAY['owner'::public.user_role, 'manager'::public.user_role, 'nurse'::public.user_role, 'receptionist'::public.user_role, 'super_admin'::public.user_role]
      )
      OR (
        private.user_has_role(clinic_id, 'doctor'::public.user_role)
        AND private.doctor_can_access_patient(patient_id, clinic_id)
      )
    )
  );

ALTER TABLE public.clinic_communication_settings
  ADD COLUMN IF NOT EXISTS send_status_sms BOOLEAN NOT NULL DEFAULT TRUE;

INSERT INTO public.notification_templates (code, channel, subject, body, variables, is_active) VALUES
  ('appointment_status_confirmed', 'sms',
   'Appointment Confirmed',
   'Hello {{patient_name}}, your appointment at {{clinic_name}} with Dr. {{doctor_name}} is confirmed for {{appointment_date}} at {{appointment_time}}.',
   ARRAY['patient_name','clinic_name','doctor_name','appointment_date','appointment_time'],
   TRUE),
  ('appointment_status_checked_in', 'sms',
   'Checked In',
   'Hello {{patient_name}}, you are checked in at {{clinic_name}} for your {{appointment_time}} appointment with Dr. {{doctor_name}}.',
   ARRAY['patient_name','clinic_name','doctor_name','appointment_time'],
   TRUE),
  ('appointment_status_waiting', 'sms',
   'In Waiting Queue',
   'Hello {{patient_name}}, Dr. {{doctor_name}} at {{clinic_name}} will see you shortly.',
   ARRAY['patient_name','clinic_name','doctor_name'],
   TRUE),
  ('appointment_status_in_progress', 'sms',
   'Visit Started',
   'Hello {{patient_name}}, your consultation with Dr. {{doctor_name}} at {{clinic_name}} is now starting.',
   ARRAY['patient_name','clinic_name','doctor_name'],
   TRUE),
  ('appointment_status_completed', 'sms',
   'Visit Completed',
   'Thank you for visiting {{clinic_name}}, {{patient_name}}. For follow-up or questions, call {{clinic_phone}}.',
   ARRAY['patient_name','clinic_name','clinic_phone'],
   TRUE),
  ('appointment_status_cancelled', 'sms',
   'Appointment Cancelled',
   'Hello {{patient_name}}, your appointment at {{clinic_name}} on {{appointment_date}} at {{appointment_time}} has been cancelled. Call {{clinic_phone}} to rebook.',
   ARRAY['patient_name','clinic_name','appointment_date','appointment_time','clinic_phone'],
   TRUE),
  ('appointment_status_no_show', 'sms',
   'Missed Appointment',
   'Hello {{patient_name}}, you missed your appointment at {{clinic_name}} on {{appointment_date}} at {{appointment_time}}. Call {{clinic_phone}} to reschedule.',
   ARRAY['patient_name','clinic_name','appointment_date','appointment_time','clinic_phone'],
   TRUE),
  ('appointment_status_rescheduled', 'sms',
   'Appointment Rescheduled',
   'Hello {{patient_name}}, your appointment at {{clinic_name}} with Dr. {{doctor_name}} has been rescheduled to {{appointment_date}} at {{appointment_time}}.',
   ARRAY['patient_name','clinic_name','doctor_name','appointment_date','appointment_time'],
   TRUE)
ON CONFLICT (clinic_id, code) DO NOTHING;

COMMIT;
