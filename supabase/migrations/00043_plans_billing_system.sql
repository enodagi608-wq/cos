-- COS Database: Complete Plans & Billing System
-- Implements mandatory plan selection, entitlement engine, cash payments, Super Admin management

-- =============================================
-- 1. ENUMS
-- =============================================

DO $$ BEGIN
  CREATE TYPE registration_status AS ENUM ('email_unverified', 'plan_pending', 'clinic_setup', 'onboarding', 'active');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE subscription_status_new AS ENUM ('trialing', 'active', 'past_due', 'grace', 'expired', 'canceled', 'suspended');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE plan_status AS ENUM ('active', 'hidden', 'archived');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE payment_method AS ENUM ('cash', 'card', 'online');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE payment_status_new AS ENUM ('pending', 'received', 'refunded', 'void', 'adjusted');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE billing_interval_new AS ENUM ('monthly', 'yearly');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- =============================================
-- 2. PLANS TABLES
-- =============================================

CREATE TABLE IF NOT EXISTS plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  description_ar TEXT,
  sort_order INTEGER DEFAULT 0,
  is_popular BOOLEAN DEFAULT FALSE,
  status plan_status DEFAULT 'active',
  trial_days INTEGER DEFAULT 14,
  trial_eligible BOOLEAN DEFAULT TRUE,
  currency TEXT DEFAULT 'USD',
  version INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES users(id),
  updated_by UUID REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS plan_prices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  billing_interval billing_interval_new NOT NULL,
  amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  currency TEXT DEFAULT 'USD',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(plan_id, billing_interval)
);

CREATE TABLE IF NOT EXISTS plan_features (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  feature_key TEXT NOT NULL,
  enabled BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(plan_id, feature_key)
);

CREATE TABLE IF NOT EXISTS plan_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  resource_key TEXT NOT NULL,
  limit_value INTEGER, -- NULL means unlimited
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(plan_id, resource_key)
);

-- =============================================
-- 3. SUBSCRIPTIONS
-- =============================================

CREATE TABLE IF NOT EXISTS clinic_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID UNIQUE NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  plan_id UUID REFERENCES plans(id),
  plan_version_snapshot JSONB,
  status TEXT NOT NULL DEFAULT 'trialing', -- trialing, active, past_due, grace, expired, canceled, suspended
  billing_interval billing_interval_new DEFAULT 'monthly',
  trial_start TIMESTAMPTZ,
  trial_end TIMESTAMPTZ,
  current_period_start TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN DEFAULT FALSE,
  grace_ends_at TIMESTAMPTZ,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS subscription_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  subscription_id UUID REFERENCES clinic_subscriptions(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  description TEXT,
  old_values JSONB,
  new_values JSONB,
  performed_by UUID REFERENCES users(id),
  performed_by_ip INET,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================
-- 4. USAGE COUNTERS
-- =============================================

CREATE TABLE IF NOT EXISTS clinic_usage_counters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  resource_key TEXT NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  quantity BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(clinic_id, resource_key, period_start)
);

-- =============================================
-- 5. PAYMENTS (CASH ONLY)
-- =============================================

CREATE TABLE IF NOT EXISTS clinic_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  subscription_id UUID REFERENCES clinic_subscriptions(id) ON DELETE SET NULL,
  amount DECIMAL(10,2) NOT NULL,
  currency TEXT DEFAULT 'USD',
  method payment_method DEFAULT 'cash',
  status payment_status_new DEFAULT 'pending',
  received_by UUID REFERENCES users(id), -- super admin
  received_at TIMESTAMPTZ,
  receipt_number TEXT UNIQUE NOT NULL,
  notes TEXT,
  plan_id UUID REFERENCES plans(id),
  period_start TIMESTAMPTZ,
  period_end TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================
-- 6. UPDATE USERS/CLINICS
-- =============================================

ALTER TABLE users ADD COLUMN IF NOT EXISTS registration_status registration_status DEFAULT 'email_unverified';
ALTER TABLE users ADD COLUMN IF NOT EXISTS selected_plan_id UUID REFERENCES plans(id);

ALTER TABLE clinics ADD COLUMN IF NOT EXISTS registration_status registration_status DEFAULT 'clinic_setup';
ALTER TABLE clinics ADD COLUMN IF NOT EXISTS subscription_id UUID REFERENCES clinic_subscriptions(id);
ALTER TABLE clinics ADD COLUMN IF NOT EXISTS currency TEXT DEFAULT 'USD';
ALTER TABLE clinics ADD COLUMN IF NOT EXISTS tax_rate DECIMAL(5,2) DEFAULT 0;
ALTER TABLE clinics ADD COLUMN IF NOT EXISTS tax_enabled BOOLEAN DEFAULT FALSE;

-- =============================================
-- 7. INDEXES
-- =============================================

CREATE INDEX IF NOT EXISTS idx_plans_status_sort ON plans(status, sort_order);
CREATE INDEX IF NOT EXISTS idx_plan_prices_plan ON plan_prices(plan_id);
CREATE INDEX IF NOT EXISTS idx_clinic_subscriptions_clinic ON clinic_subscriptions(clinic_id);
CREATE INDEX IF NOT EXISTS idx_clinic_subscriptions_status ON clinic_subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_subscription_events_clinic ON subscription_events(clinic_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_clinic_usage_counters_clinic_period ON clinic_usage_counters(clinic_id, period_start);
CREATE INDEX IF NOT EXISTS idx_clinic_payments_clinic ON clinic_payments(clinic_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_clinic_payments_status ON clinic_payments(status);

-- =============================================
-- 8. TRIGGERS
-- =============================================

CREATE TRIGGER trg_plans_updated_at BEFORE UPDATE ON plans
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_clinic_subscriptions_updated_at BEFORE UPDATE ON clinic_subscriptions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_clinic_payments_updated_at BEFORE UPDATE ON clinic_payments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_clinic_usage_counters_updated_at BEFORE UPDATE ON clinic_usage_counters
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =============================================
-- 9. RLS
-- =============================================

ALTER TABLE plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_features ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinic_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinic_usage_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinic_payments ENABLE ROW LEVEL SECURITY;

-- Plans visible to all authenticated
CREATE POLICY plans_select ON plans FOR SELECT USING (true);
CREATE POLICY plans_admin_all ON plans FOR ALL USING (is_platform_staff()) WITH CHECK (is_platform_staff());

CREATE POLICY plan_prices_select ON plan_prices FOR SELECT USING (true);
CREATE POLICY plan_prices_admin_all ON plan_prices FOR ALL USING (is_platform_staff()) WITH CHECK (is_platform_staff());

CREATE POLICY plan_features_select ON plan_features FOR SELECT USING (true);
CREATE POLICY plan_features_admin_all ON plan_features FOR ALL USING (is_platform_staff()) WITH CHECK (is_platform_staff());

CREATE POLICY plan_limits_select ON plan_limits FOR SELECT USING (true);
CREATE POLICY plan_limits_admin_all ON plan_limits FOR ALL USING (is_platform_staff()) WITH CHECK (is_platform_staff());

-- Subscriptions - clinic can see own, admin all
CREATE POLICY clinic_subscriptions_select ON clinic_subscriptions
  FOR SELECT USING (clinic_id = get_current_clinic_id() OR is_platform_staff());
CREATE POLICY clinic_subscriptions_admin ON clinic_subscriptions
  FOR ALL USING (is_platform_staff()) WITH CHECK (is_platform_staff());

CREATE POLICY subscription_events_select ON subscription_events
  FOR SELECT USING (clinic_id = get_current_clinic_id() OR is_platform_staff());
CREATE POLICY subscription_events_admin ON subscription_events
  FOR ALL USING (is_platform_staff()) WITH CHECK (is_platform_staff());

CREATE POLICY clinic_usage_counters_select ON clinic_usage_counters
  FOR SELECT USING (clinic_id = get_current_clinic_id() OR is_platform_staff());
CREATE POLICY clinic_usage_counters_admin ON clinic_usage_counters
  FOR ALL USING (is_platform_staff()) WITH CHECK (is_platform_staff());

CREATE POLICY clinic_payments_select ON clinic_payments
  FOR SELECT USING (clinic_id = get_current_clinic_id() OR is_platform_staff());
CREATE POLICY clinic_payments_admin ON clinic_payments
  FOR ALL USING (is_platform_staff()) WITH CHECK (is_platform_staff());
