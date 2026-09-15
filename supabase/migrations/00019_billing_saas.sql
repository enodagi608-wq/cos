-- COS Database: Billing & SaaS Platform (Phase 6)
-- Extends 00010_subscriptions.sql with the production subscription lifecycle,
-- plan quotas, invoicing, usage tracking, and platform operations tables.
-- Every financial action is auditable via billing_events / audit_logs.

-- =============================================
-- 1. ENUM EXTENSIONS
-- =============================================

-- Extend subscription lifecycle with provider-driven states.
DO $$ BEGIN
  ALTER TYPE subscription_status ADD VALUE IF NOT EXISTS 'past_due';
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TYPE subscription_status ADD VALUE IF NOT EXISTS 'suspended';
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TYPE subscription_status ADD VALUE IF NOT EXISTS 'paused';
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE invoice_status AS ENUM ('draft', 'pending', 'paid', 'failed', 'void', 'refunded');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE billing_interval AS ENUM ('monthly', 'yearly');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE payment_provider AS ENUM ('stripe', 'myfatoorah', 'paymob', 'tap', 'none');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE usage_counter_type AS ENUM (
    'doctors', 'receptionists', 'patients', 'appointments',
    'storage_bytes', 'whatsapp_messages', 'sms_messages',
    'emails', 'api_requests', 'ai_credits'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE ticket_status AS ENUM ('open', 'pending', 'resolved', 'closed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE ticket_priority AS ENUM ('low', 'medium', 'high', 'urgent');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE ticket_sender_type AS ENUM ('clinic', 'support');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE announcement_severity AS ENUM ('info', 'warning', 'critical');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE system_component_status AS ENUM ('operational', 'degraded', 'maintenance');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE payment_attempt_status AS ENUM ('pending', 'succeeded', 'failed', 'refunded');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- =============================================
-- 2. PLAN QUOTA COLUMNS
-- =============================================

ALTER TABLE subscription_plans
  ADD COLUMN IF NOT EXISTS max_receptionists INTEGER,
  ADD COLUMN IF NOT EXISTS max_services INTEGER,
  ADD COLUMN IF NOT EXISTS max_branches INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS max_storage_mb INTEGER,
  ADD COLUMN IF NOT EXISTS monthly_whatsapp INTEGER,
  ADD COLUMN IF NOT EXISTS monthly_sms INTEGER,
  ADD COLUMN IF NOT EXISTS monthly_emails INTEGER,
  ADD COLUMN IF NOT EXISTS monthly_ai_credits INTEGER,
  ADD COLUMN IF NOT EXISTS api_access BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS priority_support BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- =============================================
-- 3. SUBSCRIPTION LIFECYCLE COLUMNS
-- =============================================

ALTER TABLE subscriptions
  ADD COLUMN IF NOT EXISTS provider payment_provider NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS provider_customer_id TEXT,
  ADD COLUMN IF NOT EXISTS provider_subscription_id TEXT,
  ADD COLUMN IF NOT EXISTS billing_interval billing_interval NOT NULL DEFAULT 'monthly',
  ADD COLUMN IF NOT EXISTS paused_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pause_reason TEXT,
  ADD COLUMN IF NOT EXISTS resume_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancel_reason TEXT,
  ADD COLUMN IF NOT EXISTS last_payment_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS next_payment_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- =============================================
-- 4. INVOICE COLUMNS (status -> invoice_status enum)
-- =============================================

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS invoice_number TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS plan_id UUID REFERENCES subscription_plans(id),
  ADD COLUMN IF NOT EXISTS billing_interval billing_interval,
  ADD COLUMN IF NOT EXISTS items JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS subtotal DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS failed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS refund_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pdf_url TEXT,
  ADD COLUMN IF NOT EXISTS provider_invoice_id TEXT,
  ADD COLUMN IF NOT EXISTS provider_payment_id TEXT,
  ADD COLUMN IF NOT EXISTS payment_method TEXT,
  ADD COLUMN IF NOT EXISTS paid_via TEXT NOT NULL DEFAULT 'provider',
  ADD COLUMN IF NOT EXISTS note TEXT,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE invoices ALTER COLUMN status DROP DEFAULT;
ALTER TABLE invoices ALTER COLUMN status TYPE invoice_status USING (
  CASE status
    WHEN 'paid'     THEN 'paid'::invoice_status
    WHEN 'pending'  THEN 'pending'::invoice_status
    WHEN 'failed'   THEN 'failed'::invoice_status
    WHEN 'void'     THEN 'void'::invoice_status
    WHEN 'refunded' THEN 'refunded'::invoice_status
    ELSE 'draft'::invoice_status
  END
);
ALTER TABLE invoices ALTER COLUMN status SET DEFAULT 'pending';

-- =============================================
-- 5. NEW TABLES
-- =============================================

-- Credit notes (negative adjustments against paid invoices)
CREATE TABLE IF NOT EXISTS credit_notes (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id  UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  clinic_id   UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  amount      DECIMAL(10,2) NOT NULL CHECK (amount > 0),
  reason      TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'issued',
  created_by  UUID REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Immutable audit trail of every billing event (webhooks, transitions, admin actions)
CREATE TABLE IF NOT EXISTS billing_events (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id         UUID REFERENCES clinics(id) ON DELETE SET NULL,
  subscription_id   UUID REFERENCES subscriptions(id) ON DELETE SET NULL,
  event_type        TEXT NOT NULL,
  message           TEXT,
  provider          payment_provider NOT NULL DEFAULT 'none',
  provider_event_id TEXT,
  payload           JSONB NOT NULL DEFAULT '{}',
  status            TEXT NOT NULL DEFAULT 'received',
  error_message     TEXT,
  created_by        UUID REFERENCES users(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Every payment attempt against an invoice
CREATE TABLE IF NOT EXISTS payment_attempts (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id          UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  clinic_id           UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  provider            payment_provider NOT NULL DEFAULT 'none',
  amount              DECIMAL(10,2) NOT NULL,
  status              payment_attempt_status NOT NULL DEFAULT 'pending',
  provider_payment_id TEXT,
  error_message       TEXT,
  metadata            JSONB NOT NULL DEFAULT '{}',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Monthly usage counters per clinic (billed quotas)
CREATE TABLE IF NOT EXISTS usage_counters (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id    UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  counter_type usage_counter_type NOT NULL,
  period_start DATE NOT NULL,
  period_end   DATE NOT NULL,
  quantity     BIGINT NOT NULL DEFAULT 0,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, counter_type, period_start)
);

-- Platform feature flags (global toggles)
CREATE TABLE IF NOT EXISTS feature_flags (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key            TEXT UNIQUE NOT NULL,
  label          TEXT NOT NULL,
  description    TEXT,
  enabled        BOOLEAN NOT NULL DEFAULT TRUE,
  rollout_percent SMALLINT NOT NULL DEFAULT 100 CHECK (rollout_percent BETWEEN 0 AND 100),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Platform announcements (shown to all clinics)
CREATE TABLE IF NOT EXISTS announcements (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title      TEXT NOT NULL,
  title_ar   TEXT,
  body       TEXT NOT NULL,
  body_ar    TEXT,
  severity   announcement_severity NOT NULL DEFAULT 'info',
  starts_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  ends_at    TIMESTAMPTZ,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Support tickets (clinics <-> platform support)
CREATE TABLE IF NOT EXISTS support_tickets (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id    UUID REFERENCES clinics(id) ON DELETE SET NULL,
  subject      TEXT NOT NULL,
  description  TEXT NOT NULL,
  status       ticket_status NOT NULL DEFAULT 'open',
  priority     ticket_priority NOT NULL DEFAULT 'medium',
  assignee_id  UUID REFERENCES users(id),
  created_by   UUID NOT NULL REFERENCES users(id),
  resolved_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS support_ticket_messages (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id   UUID NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  sender_id   UUID NOT NULL REFERENCES users(id),
  sender_type ticket_sender_type NOT NULL,
  body        TEXT NOT NULL,
  attachments JSONB NOT NULL DEFAULT '[]',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Impersonation sessions (super admin acting as a clinic user, fully audited)
CREATE TABLE IF NOT EXISTS impersonation_sessions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id  UUID NOT NULL REFERENCES users(id),
  target_user_id UUID NOT NULL REFERENCES users(id),
  clinic_id      UUID REFERENCES clinics(id) ON DELETE SET NULL,
  reason         TEXT,
  started_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at       TIMESTAMPTZ,
  access_log_id  UUID,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- System status / maintenance mode (single row per component)
CREATE TABLE IF NOT EXISTS system_status (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  component  TEXT UNIQUE NOT NULL,
  status     system_component_status NOT NULL DEFAULT 'operational',
  message    TEXT,
  message_ar TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ends_at    TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Platform-wide event log (observability: errors, secret rotations, admin actions)
CREATE TABLE IF NOT EXISTS platform_events (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  severity   TEXT NOT NULL DEFAULT 'info',
  message    TEXT,
  actor_id   UUID,
  clinic_id  UUID REFERENCES clinics(id) ON DELETE SET NULL,
  payload    JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enabled payment providers (credentials live in env vars, never in the DB)
CREATE TABLE IF NOT EXISTS payment_provider_accounts (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider   payment_provider UNIQUE NOT NULL,
  label      TEXT NOT NULL,
  test_mode  BOOLEAN NOT NULL DEFAULT TRUE,
  is_active  BOOLEAN NOT NULL DEFAULT FALSE,
  config     JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================
-- 6. HELPERS
-- =============================================

-- Platform staff (super_admin / support membership in any clinic)
CREATE OR REPLACE FUNCTION is_platform_staff()
RETURNS BOOLEAN LANGUAGE SQL STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM clinic_users cu
    WHERE cu.user_id = auth.uid()
      AND cu.status = 'active'
      AND cu.role IN ('super_admin'::user_role, 'support'::user_role)
  );
$$;

COMMENT ON FUNCTION is_platform_staff IS 'Returns TRUE when the current user is a super_admin or support member in any clinic (platform staff).';

-- Atomic monthly usage counter increment (idempotent per month)
CREATE OR REPLACE FUNCTION increment_usage_counter(
  p_clinic_id    UUID,
  p_counter_type usage_counter_type,
  p_quantity     BIGINT DEFAULT 1
)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_period_start DATE;
  v_period_end   DATE;
BEGIN
  v_period_start := date_trunc('month', now())::DATE;
  v_period_end   := (date_trunc('month', now()) + INTERVAL '1 month')::DATE;

  INSERT INTO usage_counters (clinic_id, counter_type, period_start, period_end, quantity)
  VALUES (p_clinic_id, p_counter_type, v_period_start, v_period_end, p_quantity)
  ON CONFLICT (clinic_id, counter_type, period_start)
  DO UPDATE SET
    quantity   = usage_counters.quantity + EXCLUDED.quantity,
    updated_at = now();
END;
$$;

COMMENT ON FUNCTION increment_usage_counter IS 'Atomically increments the monthly usage counter for a clinic.';

-- Touch updated_at on row changes
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- =============================================
-- 7. INDEXES
-- =============================================

CREATE INDEX IF NOT EXISTS idx_invoices_clinic_created ON invoices (clinic_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices (status);
CREATE INDEX IF NOT EXISTS idx_invoices_subscription ON invoices (subscription_id);
CREATE INDEX IF NOT EXISTS idx_credit_notes_invoice ON credit_notes (invoice_id);
CREATE INDEX IF NOT EXISTS idx_billing_events_clinic_created ON billing_events (clinic_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_billing_events_subscription ON billing_events (subscription_id);
CREATE INDEX IF NOT EXISTS idx_billing_events_status ON billing_events (status);
CREATE INDEX IF NOT EXISTS idx_payment_attempts_invoice ON payment_attempts (invoice_id);
CREATE INDEX IF NOT EXISTS idx_payment_attempts_clinic_created ON payment_attempts (clinic_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_usage_counters_clinic_period ON usage_counters (clinic_id, period_start);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status_created ON support_tickets (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_tickets_clinic_created ON support_tickets (clinic_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ticket_messages_ticket_created ON support_ticket_messages (ticket_id, created_at);
CREATE INDEX IF NOT EXISTS idx_announcements_window ON announcements (starts_at, ends_at);
CREATE INDEX IF NOT EXISTS idx_platform_events_created ON platform_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_platform_events_type ON platform_events (event_type);
CREATE INDEX IF NOT EXISTS idx_impersonation_sessions_admin ON impersonation_sessions (admin_user_id, started_at DESC);

-- =============================================
-- 8. UPDATED_AT TRIGGERS
-- =============================================

CREATE TRIGGER trg_plans_updated_at BEFORE UPDATE ON subscription_plans
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_subscriptions_updated_at BEFORE UPDATE ON subscriptions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_invoices_updated_at BEFORE UPDATE ON invoices
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_usage_counters_updated_at BEFORE UPDATE ON usage_counters
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_feature_flags_updated_at BEFORE UPDATE ON feature_flags
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_announcements_updated_at BEFORE UPDATE ON announcements
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_support_tickets_updated_at BEFORE UPDATE ON support_tickets
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_system_status_updated_at BEFORE UPDATE ON system_status
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_payment_provider_accounts_updated_at BEFORE UPDATE ON payment_provider_accounts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =============================================
-- 9. ROW LEVEL SECURITY
-- =============================================

-- Subscription plans: readable by everyone, writable by platform staff only
ALTER TABLE subscription_plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY subscription_plans_select ON subscription_plans
  FOR SELECT USING (true);

CREATE POLICY subscription_plans_insert ON subscription_plans
  FOR INSERT WITH CHECK (is_platform_staff());

CREATE POLICY subscription_plans_update ON subscription_plans
  FOR UPDATE USING (is_platform_staff());

CREATE POLICY subscription_plans_delete ON subscription_plans
  FOR DELETE USING (is_platform_staff());

-- Credit notes: tenant read, owner/super_admin writes
ALTER TABLE credit_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY credit_notes_select ON credit_notes
  FOR SELECT USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin'::user_role)
  );

CREATE POLICY credit_notes_insert ON credit_notes
  FOR INSERT WITH CHECK (
    clinic_id = get_current_clinic_id()
    AND user_has_any_role(clinic_id, ARRAY['owner'::user_role, 'super_admin'::user_role])
  );

CREATE POLICY credit_notes_update ON credit_notes
  FOR UPDATE USING (
    clinic_id = get_current_clinic_id()
    AND user_has_any_role(clinic_id, ARRAY['owner'::user_role, 'super_admin'::user_role])
  );

-- Platform staff (support/super_admin without a clinic membership) operate across tenants
CREATE POLICY credit_notes_platform_staff ON credit_notes
  FOR ALL USING (is_platform_staff()) WITH CHECK (is_platform_staff());

CREATE POLICY subscriptions_platform_staff ON subscriptions
  FOR ALL USING (is_platform_staff()) WITH CHECK (is_platform_staff());

CREATE POLICY invoices_platform_staff ON invoices
  FOR ALL USING (is_platform_staff()) WITH CHECK (is_platform_staff());

CREATE POLICY payment_attempts_platform_staff ON payment_attempts
  FOR ALL USING (is_platform_staff()) WITH CHECK (is_platform_staff());

-- Billing events: tenant read + insert, super_admin delete
ALTER TABLE billing_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY billing_events_select ON billing_events
  FOR SELECT USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin'::user_role)
  );

CREATE POLICY billing_events_insert ON billing_events
  FOR INSERT WITH CHECK (
    clinic_id = get_current_clinic_id()
    OR is_platform_staff()
  );

CREATE POLICY billing_events_delete ON billing_events
  FOR DELETE USING (is_platform_staff());

-- Payment attempts: tenant read, platform staff writes
ALTER TABLE payment_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY payment_attempts_select ON payment_attempts
  FOR SELECT USING (
    clinic_id = get_current_clinic_id()
    OR is_platform_staff()
  );

CREATE POLICY payment_attempts_insert ON payment_attempts
  FOR INSERT WITH CHECK (
    clinic_id = get_current_clinic_id()
    OR is_platform_staff()
  );

CREATE POLICY payment_attempts_update ON payment_attempts
  FOR UPDATE USING (is_platform_staff());

-- Usage counters: tenant isolation (same shape as subscriptions)
ALTER TABLE usage_counters ENABLE ROW LEVEL SECURITY;

CREATE POLICY usage_counters_tenant_isolation ON usage_counters
  FOR ALL USING (
    clinic_id = get_current_clinic_id()
    OR user_has_role(clinic_id, 'super_admin'::user_role)
    OR is_platform_staff()
  );

-- Feature flags: readable by authenticated, writable by platform staff
ALTER TABLE feature_flags ENABLE ROW LEVEL SECURITY;

CREATE POLICY feature_flags_select ON feature_flags FOR SELECT USING (true);
CREATE POLICY feature_flags_insert ON feature_flags FOR INSERT WITH CHECK (is_platform_staff());
CREATE POLICY feature_flags_update ON feature_flags FOR UPDATE USING (is_platform_staff());
CREATE POLICY feature_flags_delete ON feature_flags FOR DELETE USING (is_platform_staff());

-- Announcements: readable by authenticated, writable by platform staff
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;

CREATE POLICY announcements_select ON announcements FOR SELECT USING (true);
CREATE POLICY announcements_insert ON announcements FOR INSERT WITH CHECK (is_platform_staff());
CREATE POLICY announcements_update ON announcements FOR UPDATE USING (is_platform_staff());
CREATE POLICY announcements_delete ON announcements FOR DELETE USING (is_platform_staff());

-- Support tickets: own clinic or platform staff
ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;

CREATE POLICY support_tickets_select ON support_tickets
  FOR SELECT USING (
    clinic_id = get_current_clinic_id()
    OR is_platform_staff()
  );

CREATE POLICY support_tickets_insert ON support_tickets
  FOR INSERT WITH CHECK (
    clinic_id = get_current_clinic_id()
    OR is_platform_staff()
  );

CREATE POLICY support_tickets_update ON support_tickets
  FOR UPDATE USING (
    clinic_id = get_current_clinic_id()
    OR is_platform_staff()
  );

-- Ticket messages: member of the ticket's clinic or platform staff
ALTER TABLE support_ticket_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY support_ticket_messages_select ON support_ticket_messages
  FOR SELECT USING (
    ticket_id IN (SELECT id FROM support_tickets WHERE clinic_id = get_current_clinic_id())
    OR is_platform_staff()
  );

CREATE POLICY support_ticket_messages_insert ON support_ticket_messages
  FOR INSERT WITH CHECK (
    ticket_id IN (SELECT id FROM support_tickets WHERE clinic_id = get_current_clinic_id())
    OR is_platform_staff()
  );

-- Impersonation sessions: platform staff only
ALTER TABLE impersonation_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY impersonation_sessions_all ON impersonation_sessions
  FOR ALL USING (is_platform_staff()) WITH CHECK (is_platform_staff());

-- System status: readable by authenticated, writable by platform staff
ALTER TABLE system_status ENABLE ROW LEVEL SECURITY;

CREATE POLICY system_status_select ON system_status FOR SELECT USING (true);
CREATE POLICY system_status_insert ON system_status FOR INSERT WITH CHECK (is_platform_staff());
CREATE POLICY system_status_update ON system_status FOR UPDATE USING (is_platform_staff());
CREATE POLICY system_status_delete ON system_status FOR DELETE USING (is_platform_staff());

-- Platform events: insert by authenticated, read by platform staff
ALTER TABLE platform_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY platform_events_insert ON platform_events FOR INSERT WITH CHECK (is_platform_staff());
CREATE POLICY platform_events_select ON platform_events FOR SELECT USING (is_platform_staff());

-- Payment provider accounts: platform staff only
ALTER TABLE payment_provider_accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY payment_provider_accounts_all ON payment_provider_accounts
  FOR ALL USING (is_platform_staff()) WITH CHECK (is_platform_staff());

-- =============================================
-- 10. PLAN QUOTA SEED
-- =============================================

UPDATE subscription_plans SET
  max_receptionists = 2,
  max_services      = 20,
  max_branches      = 1,
  max_storage_mb    = 512,
  monthly_whatsapp  = 0,
  monthly_sms       = 0,
  monthly_emails    = 500,
  monthly_ai_credits = 0,
  api_access        = FALSE,
  priority_support  = FALSE
WHERE code = 'starter';

UPDATE subscription_plans SET
  max_receptionists = 5,
  max_services      = 50,
  max_branches      = 1,
  max_storage_mb    = 2048,
  monthly_whatsapp  = 100,
  monthly_sms       = 100,
  monthly_emails    = 5000,
  monthly_ai_credits = 100,
  api_access        = FALSE,
  priority_support  = FALSE
WHERE code = 'professional';

UPDATE subscription_plans SET
  max_receptionists = 10,
  max_services      = 100,
  max_branches      = 3,
  max_storage_mb    = 8192,
  monthly_whatsapp  = 1000,
  monthly_sms       = 500,
  monthly_emails    = 20000,
  monthly_ai_credits = 500,
  api_access        = TRUE,
  priority_support  = TRUE
WHERE code = 'business';

UPDATE subscription_plans SET
  max_receptionists = NULL,
  max_services      = NULL,
  max_branches      = 10,
  max_storage_mb    = 32768,
  monthly_whatsapp  = NULL,
  monthly_sms       = NULL,
  monthly_emails    = NULL,
  monthly_ai_credits = NULL,
  api_access        = TRUE,
  priority_support  = TRUE
WHERE code = 'enterprise';

-- Platform feature flags (launch set)
INSERT INTO feature_flags (key, label, description, enabled) VALUES
  ('online_booking',    'Online booking',      'Public booking page + waitlist', TRUE),
  ('patient_portal',    'Patient portal',      'Patient self-service portal', TRUE),
  ('chat',              'Chat',                'In-app clinic chat', TRUE),
  ('whatsapp',          'WhatsApp',            'WhatsApp notifications', TRUE),
  ('sms',               'SMS',                 'SMS notifications', TRUE),
  ('email',             'Email',               'Email notifications', TRUE),
  ('reports',           'Reports',             'Basic reports', TRUE),
  ('advanced_reports',  'Advanced reports',    'Advanced analytics reports', TRUE),
  ('api_access',        'Public API',          'External API access', FALSE),
  ('ai_assistant',      'AI assistant',        'AI-powered assistant (Phase 7)', FALSE),
  ('demo_mode',         'Demo mode',           'Demo data & sandbox features', TRUE)
ON CONFLICT (key) DO NOTHING;

-- System status: all operational
INSERT INTO system_status (component, status) VALUES ('platform', 'operational')
ON CONFLICT (component) DO NOTHING;

-- No payment providers enabled by default (credentials are env-gated)
INSERT INTO payment_provider_accounts (provider, label, test_mode, is_active)
VALUES ('none', 'Manual / Offline', TRUE, TRUE)
ON CONFLICT (provider) DO NOTHING;
