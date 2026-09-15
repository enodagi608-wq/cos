-- COS Database: Communication & Patient Engagement (Phase 4)
-- 1) RLS on communication tables (was missing)
-- 2) Clinic communication settings
-- 3) Default notification templates
-- 4) Indexes for reminder processing

-- =============================================
-- RLS ENABLE
-- =============================================

ALTER TABLE notification_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;

-- Jobs gain tenant scoping (system-wide jobs keep clinic_id NULL)
ALTER TABLE jobs ADD COLUMN clinic_id UUID REFERENCES clinics(id) ON DELETE CASCADE;

-- Inbound patient messages (WhatsApp webhook) are not staff user messages
ALTER TABLE messages ALTER COLUMN sender_id DROP NOT NULL;
ALTER TABLE messages ADD COLUMN patient_sender_id UUID REFERENCES patients(id);

-- =============================================
-- CLINIC COMMUNICATION SETTINGS
-- =============================================

CREATE TABLE clinic_communication_settings (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id            UUID UNIQUE NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  reminder_enabled     BOOLEAN NOT NULL DEFAULT TRUE,
  reminder_lead_times  INTEGER[] NOT NULL DEFAULT '{1440,120}',
  reminder_channels    notification_channel[] NOT NULL DEFAULT '{email,whatsapp}',
  send_confirmation    BOOLEAN NOT NULL DEFAULT TRUE,
  send_cancellation    BOOLEAN NOT NULL DEFAULT TRUE,
  send_reschedule      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE clinic_communication_settings ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE clinic_communication_settings IS
  'Per-clinic settings for appointment reminders and automatic notifications';

-- =============================================
-- RLS POLICIES
-- =============================================

-- Notification templates: global (clinic_id NULL) or tenant-scoped
CREATE POLICY notification_templates_tenant_isolation ON notification_templates
  FOR ALL USING (
    clinic_id IS NULL
    OR clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin'::user_role)
  );

-- WhatsApp config: tenant isolation
CREATE POLICY whatsapp_config_tenant_isolation ON whatsapp_config
  FOR ALL USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin'::user_role)
  );

-- Jobs: tenant isolation via clinic_id; system-wide jobs are super_admin only
CREATE POLICY jobs_tenant_isolation ON jobs
  FOR ALL USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin'::user_role)
  );

-- Communication settings: tenant isolation
CREATE POLICY comm_settings_tenant_isolation ON clinic_communication_settings
  FOR ALL USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin'::user_role)
  );

-- =============================================
-- UNIQUE CONSTRAINTS & INDEXES
-- =============================================

-- Global templates (clinic_id NULL) share codes across clinics;
-- NULLS NOT DISTINCT makes the unique index cover them.
CREATE UNIQUE INDEX notification_templates_code_unique
  ON notification_templates (clinic_id, code) NULLS NOT DISTINCT;

CREATE INDEX idx_notifications_clinic_created ON notifications (clinic_id, created_at DESC);
CREATE INDEX idx_notifications_template ON notifications (template_id);
CREATE INDEX idx_messages_created ON messages (conversation_id, created_at DESC);
CREATE INDEX idx_whatsapp_config_active ON whatsapp_config (is_active) WHERE is_active = TRUE;
CREATE INDEX idx_jobs_clinic_pending ON jobs (clinic_id, status, scheduled_at) WHERE status = 'pending';

-- =============================================
-- DEFAULT TEMPLATES (global, clinic_id NULL)
-- =============================================

INSERT INTO notification_templates (code, channel, subject, body, variables, is_active) VALUES
  ('appointment_confirmation', 'email',
   'Appointment Confirmation — {{clinic_name}}',
   '<p>Dear {{patient_name}},</p><p>Your appointment at <strong>{{clinic_name}}</strong> is confirmed:</p><ul><li>Date: {{appointment_date}}</li><li>Time: {{appointment_time}}</li><li>Doctor: {{doctor_name}}</li><li>Service: {{service_name}}</li></ul><p>If you need to reschedule, please contact us at {{clinic_phone}}.</p>',
   ARRAY['patient_name','clinic_name','appointment_date','appointment_time','doctor_name','service_name','clinic_phone'],
   TRUE),

  ('appointment_confirmation', 'whatsapp',
   'Appointment Confirmation',
   'Dear {{patient_name}}, your appointment at {{clinic_name}} is confirmed: {{appointment_date}} at {{appointment_time}} with Dr. {{doctor_name}} ({{service_name}}). Contact {{clinic_phone}} to reschedule.',
   ARRAY['patient_name','clinic_name','appointment_date','appointment_time','doctor_name','service_name','clinic_phone'],
   TRUE),

  ('appointment_reminder', 'email',
   'Reminder: Upcoming Appointment at {{clinic_name}}',
   '<p>Dear {{patient_name}},</p><p>This is a friendly reminder that you have an appointment at <strong>{{clinic_name}}</strong>:</p><ul><li>Date: {{appointment_date}}</li><li>Time: {{appointment_time}}</li><li>Doctor: {{doctor_name}}</li></ul><p>We look forward to seeing you!</p>',
   ARRAY['patient_name','clinic_name','appointment_date','appointment_time','doctor_name'],
   TRUE),

  ('appointment_reminder', 'whatsapp',
   'Appointment Reminder',
   'Reminder {{patient_name}}: you have an appointment at {{clinic_name}} on {{appointment_date}} at {{appointment_time}} with Dr. {{doctor_name}}.',
   ARRAY['patient_name','clinic_name','appointment_date','appointment_time','doctor_name'],
   TRUE),

  ('appointment_reminder', 'sms',
   'Appointment Reminder',
   'Reminder: {{appointment_date}} {{appointment_time}} at {{clinic_name}} with Dr. {{doctor_name}}.',
   ARRAY['clinic_name','appointment_date','appointment_time','doctor_name'],
   TRUE),

  ('appointment_cancelled', 'email',
   'Appointment Cancelled — {{clinic_name}}',
   '<p>Dear {{patient_name}},</p><p>Your appointment at <strong>{{clinic_name}}</strong> scheduled for {{appointment_date}} at {{appointment_time}} has been cancelled.</p><p>To book a new appointment, contact us at {{clinic_phone}}.</p>',
   ARRAY['patient_name','clinic_name','appointment_date','appointment_time','clinic_phone'],
   TRUE),

  ('appointment_cancelled', 'whatsapp',
   'Appointment Cancelled',
   'Dear {{patient_name}}, your appointment at {{clinic_name}} on {{appointment_date}} at {{appointment_time}} has been cancelled. Contact {{clinic_phone}} to rebook.',
   ARRAY['patient_name','clinic_name','appointment_date','appointment_time','clinic_phone'],
   TRUE),

  ('appointment_rescheduled', 'email',
   'Appointment Rescheduled — {{clinic_name}}',
   '<p>Dear {{patient_name}},</p><p>Your appointment at <strong>{{clinic_name}}</strong> has been rescheduled:</p><ul><li>New date: {{appointment_date}}</li><li>New time: {{appointment_time}}</li><li>Doctor: {{doctor_name}}</li></ul><p>Contact us at {{clinic_phone}} if this no longer works for you.</p>',
   ARRAY['patient_name','clinic_name','appointment_date','appointment_time','doctor_name','clinic_phone'],
   TRUE),

  ('waitlist_available', 'whatsapp',
   'Appointment Available',
   'Good news {{patient_name}}! An appointment at {{clinic_name}} on {{appointment_date}} at {{appointment_time}} has opened up. Reply or call {{clinic_phone}} to book it.',
   ARRAY['patient_name','clinic_name','appointment_date','appointment_time','clinic_phone'],
   TRUE),

  ('waitlist_available', 'sms',
   'Appointment Available',
   'Good news {{patient_name}}! An appointment on {{appointment_date}} at {{appointment_time}} at {{clinic_name}} is available. Call {{clinic_phone}} to book.',
   ARRAY['patient_name','clinic_name','appointment_date','appointment_time','clinic_phone'],
   TRUE)
ON CONFLICT (clinic_id, code) DO NOTHING;
