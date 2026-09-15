-- COS Database: Communication
-- Notifications, chat, WhatsApp integration.

CREATE TABLE notification_templates (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id       UUID REFERENCES clinics(id) ON DELETE CASCADE,
  code            TEXT NOT NULL,
  channel         notification_channel NOT NULL,
  subject         TEXT,
  body            TEXT NOT NULL,
  variables       TEXT[],
  is_active       BOOLEAN DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE notifications (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id           UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  user_id             UUID REFERENCES users(id),
  appointment_id      UUID REFERENCES appointments(id) ON DELETE SET NULL,
  channel             notification_channel NOT NULL,
  template_id         UUID REFERENCES notification_templates(id),
  title               TEXT NOT NULL,
  body                TEXT NOT NULL,
  status              notification_status NOT NULL DEFAULT 'pending',
  provider            communication_provider,
  provider_message_id TEXT,
  sent_at             TIMESTAMPTZ,
  delivered_at        TIMESTAMPTZ,
  error_message       TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE conversations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id       UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  appointment_id  UUID REFERENCES appointments(id) ON DELETE SET NULL,
  patient_id      UUID REFERENCES patients(id),
  doctor_id       UUID REFERENCES doctors(id),
  status          TEXT DEFAULT 'active',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at       TIMESTAMPTZ
);

CREATE TABLE messages (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id       UUID NOT NULL REFERENCES users(id),
  sender_role     user_role NOT NULL,
  content         TEXT,
  message_type    message_type NOT NULL DEFAULT 'text',
  attachment_url  TEXT,
  is_read         BOOLEAN DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE whatsapp_config (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id           UUID UNIQUE NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  provider            communication_provider NOT NULL DEFAULT 'meta',
  phone_number_id     TEXT,
  business_account_id TEXT,
  api_key             TEXT,
  webhook_secret      TEXT,
  is_active           BOOLEAN DEFAULT FALSE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
