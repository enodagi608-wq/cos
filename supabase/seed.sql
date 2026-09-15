-- COS Development Seed Data
-- Only for development environments. Never run in production.

-- Create a demo clinic
INSERT INTO clinics (name, slug, timezone, language, status, is_demo, setup_completion)
VALUES ('COS Demo Clinic', 'cos-demo', 'Asia/Beirut', 'ar', 'active', TRUE, 100);

-- Create a demo owner user (auth_uid set manually after Supabase Auth user creation)
INSERT INTO users (email, display_name, status)
VALUES ('owner@cosdemo.com', 'أحمد مدير', 'active');

-- Link user to clinic as owner
INSERT INTO clinic_users (clinic_id, user_id, role, is_owner, status)
VALUES (
  (SELECT id FROM clinics WHERE slug = 'cos-demo'),
  (SELECT id FROM users WHERE email = 'owner@cosdemo.com'),
  'owner', TRUE, 'active'
);

-- Create trial subscription
INSERT INTO subscriptions (clinic_id, plan_id, status, current_period_end)
VALUES (
  (SELECT id FROM clinics WHERE slug = 'cos-demo'),
  (SELECT id FROM subscription_plans WHERE code = 'starter'),
  'trial', now() + INTERVAL '14 days'
);

-- Insert working hours (Saturday-Thursday, 9am-5pm)
INSERT INTO working_hours (clinic_id, day_of_week, start_time, end_time)
SELECT
  (SELECT id FROM clinics WHERE slug = 'cos-demo'),
  day, '09:00'::TIME, '17:00'::TIME
FROM (VALUES (0), (1), (2), (3), (4), (5)) AS days(day);
