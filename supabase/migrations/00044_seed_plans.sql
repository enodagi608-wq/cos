-- Seed default plans

INSERT INTO plans (name, slug, description, description_ar, sort_order, is_popular, status, trial_days, currency)
VALUES
  ('Starter', 'starter', 'Perfect for small clinics getting started', 'مثالي للعيادات الصغيرة', 1, FALSE, 'active', 14, 'USD'),
  ('Professional', 'professional', 'For growing clinics with more staff', 'للعيادات النامية', 2, TRUE, 'active', 14, 'USD'),
  ('Enterprise', 'enterprise', 'For multi-branch clinics and hospitals', 'للعيادات متعددة الفروع', 3, FALSE, 'active', 14, 'USD')
ON CONFLICT (slug) DO NOTHING;

-- Plan prices
INSERT INTO plan_prices (plan_id, billing_interval, amount, currency)
SELECT p.id, 'monthly', 29.00, 'USD' FROM plans p WHERE p.slug = 'starter'
ON CONFLICT (plan_id, billing_interval) DO NOTHING;

INSERT INTO plan_prices (plan_id, billing_interval, amount, currency)
SELECT p.id, 'yearly', 290.00, 'USD' FROM plans p WHERE p.slug = 'starter'
ON CONFLICT (plan_id, billing_interval) DO NOTHING;

INSERT INTO plan_prices (plan_id, billing_interval, amount, currency)
SELECT p.id, 'monthly', 79.00, 'USD' FROM plans p WHERE p.slug = 'professional'
ON CONFLICT (plan_id, billing_interval) DO NOTHING;

INSERT INTO plan_prices (plan_id, billing_interval, amount, currency)
SELECT p.id, 'yearly', 790.00, 'USD' FROM plans p WHERE p.slug = 'professional'
ON CONFLICT (plan_id, billing_interval) DO NOTHING;

INSERT INTO plan_prices (plan_id, billing_interval, amount, currency)
SELECT p.id, 'monthly', 199.00, 'USD' FROM plans p WHERE p.slug = 'enterprise'
ON CONFLICT (plan_id, billing_interval) DO NOTHING;

INSERT INTO plan_prices (plan_id, billing_interval, amount, currency)
SELECT p.id, 'yearly', 1990.00, 'USD' FROM plans p WHERE p.slug = 'enterprise'
ON CONFLICT (plan_id, billing_interval) DO NOTHING;

-- Plan features
INSERT INTO plan_features (plan_id, feature_key, enabled)
SELECT p.id, f.key, f.enabled FROM plans p CROSS JOIN (VALUES
  ('starter','appointments',true),
  ('starter','patients',true),
  ('starter','prescriptions',true),
  ('starter','invoices',true),
  ('starter','reports',false),
  ('starter','inventory',false),
  ('starter','multi_branch',false),
  ('starter','custom_roles',false),
  ('starter','data_export',false),
  ('starter','api_access',false),
  ('professional','appointments',true),
  ('professional','patients',true),
  ('professional','prescriptions',true),
  ('professional','invoices',true),
  ('professional','reports',true),
  ('professional','inventory',true),
  ('professional','multi_branch',false),
  ('professional','custom_roles',false),
  ('professional','data_export',true),
  ('professional','api_access',false),
  ('enterprise','appointments',true),
  ('enterprise','patients',true),
  ('enterprise','prescriptions',true),
  ('enterprise','invoices',true),
  ('enterprise','reports',true),
  ('enterprise','inventory',true),
  ('enterprise','multi_branch',true),
  ('enterprise','custom_roles',true),
  ('enterprise','data_export',true),
  ('enterprise','api_access',true)
) AS f(slug, key, enabled) WHERE p.slug = f.slug
ON CONFLICT (plan_id, feature_key) DO NOTHING;

-- Plan limits
INSERT INTO plan_limits (plan_id, resource_key, limit_value)
SELECT p.id, l.key, l.val FROM plans p CROSS JOIN (VALUES
  ('starter','staff_users',3),
  ('starter','doctors',1),
  ('starter','patients',100),
  ('starter','appointments_per_month',200),
  ('starter','branches',1),
  ('starter','storage_mb',512),
  ('starter','notifications_per_month',500),
  ('professional','staff_users',10),
  ('professional','doctors',3),
  ('professional','patients',1000),
  ('professional','appointments_per_month',2000),
  ('professional','branches',1),
  ('professional','storage_mb',2048),
  ('professional','notifications_per_month',5000),
  ('enterprise','staff_users',NULL),
  ('enterprise','doctors',NULL),
  ('enterprise','patients',NULL),
  ('enterprise','appointments_per_month',NULL),
  ('enterprise','branches',NULL),
  ('enterprise','storage_mb',NULL),
  ('enterprise','notifications_per_month',NULL)
) AS l(slug, key, val) WHERE p.slug = l.slug
ON CONFLICT (plan_id, resource_key) DO NOTHING;
