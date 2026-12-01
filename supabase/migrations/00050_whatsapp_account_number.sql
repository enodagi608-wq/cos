-- Per-clinic WhatsApp Business Account Number & Automatic Status Notifications

ALTER TABLE public.whatsapp_config
  ADD COLUMN IF NOT EXISTS whatsapp_number TEXT,
  ADD COLUMN IF NOT EXISTS auto_notify_whatsapp BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE public.clinic_communication_settings
  ADD COLUMN IF NOT EXISTS send_status_whatsapp BOOLEAN NOT NULL DEFAULT TRUE;

COMMENT ON COLUMN public.whatsapp_config.whatsapp_number IS
  'Clinic WhatsApp Business phone number in E.164 format (e.g. +9613123456)';

COMMENT ON COLUMN public.clinic_communication_settings.send_status_whatsapp IS
  'Automatically send WhatsApp alerts when appointment status changes';

INSERT INTO public.notification_templates (clinic_id, code, channel, subject, body, variables, is_active)
VALUES
  (
    NULL,
    'appointment_rescheduled',
    'whatsapp',
    'Appointment Rescheduled',
    'Hello {{patient_name}}, your appointment at {{clinic_name}} has been rescheduled to {{appointment_date}} at {{appointment_time}} with Dr. {{doctor_name}}. Contact {{clinic_phone}} for help.',
    ARRAY['patient_name','clinic_name','appointment_date','appointment_time','doctor_name','clinic_phone'],
    TRUE
  ),
  (
    NULL,
    'appointment_status_checked_in',
    'whatsapp',
    'Checked In',
    'Hello {{patient_name}}, you are checked in at {{clinic_name}} for your {{appointment_time}} visit with Dr. {{doctor_name}}.',
    ARRAY['patient_name','clinic_name','appointment_time','doctor_name'],
    TRUE
  ),
  (
    NULL,
    'appointment_status_waiting',
    'whatsapp',
    'In Waiting Queue',
    'Hello {{patient_name}}, you are now in the waiting queue at {{clinic_name}}. Dr. {{doctor_name}} will see you shortly.',
    ARRAY['patient_name','clinic_name','doctor_name'],
    TRUE
  ),
  (
    NULL,
    'appointment_status_in_progress',
    'whatsapp',
    'Consultation Started',
    'Hello {{patient_name}}, your consultation at {{clinic_name}} with Dr. {{doctor_name}} is starting now.',
    ARRAY['patient_name','clinic_name','doctor_name'],
    TRUE
  ),
  (
    NULL,
    'appointment_status_completed',
    'whatsapp',
    'Visit Completed',
    'Thank you for visiting {{clinic_name}}, {{patient_name}}. Wishing you good health. Call {{clinic_phone}} if you need anything.',
    ARRAY['patient_name','clinic_name','clinic_phone'],
    TRUE
  ),
  (
    NULL,
    'appointment_status_no_show',
    'whatsapp',
    'Missed Appointment',
    'Hello {{patient_name}}, you missed your appointment at {{clinic_name}} on {{appointment_date}} at {{appointment_time}}. Call {{clinic_phone}} to rebook.',
    ARRAY['patient_name','clinic_name','appointment_date','appointment_time','clinic_phone'],
    TRUE
  )
ON CONFLICT (clinic_id, code) DO NOTHING;
