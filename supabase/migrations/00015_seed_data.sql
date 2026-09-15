-- COS Database: Seed Data

-- System Roles
INSERT INTO roles (name, description, is_system) VALUES
  ('super_admin',   'Platform administrator with full access', TRUE),
  ('support',       'Support agent with limited admin access', TRUE),
  ('owner',         'Clinic owner with full clinic control', TRUE),
  ('manager',       'Clinic manager (no subscription access)', TRUE),
  ('receptionist',  'Front desk — appointments, patients, check-in', TRUE),
  ('doctor',        'Physician — schedule, patients, notes', TRUE),
  ('nurse',         'Nurse — limited patient access', TRUE)
ON CONFLICT (name) DO NOTHING;

-- Subscription Plans (launch pricing)
INSERT INTO subscription_plans (name, code, max_doctors, max_patients, price_monthly, features, sort_order) VALUES
  ('Starter',      'starter',      1,  NULL, 9.00,
   '{"appointments": true, "calendar": true, "patients": true, "online_booking": true}',
   1),
  ('Professional', 'professional', 5,  NULL, 29.00,
   '{"appointments": true, "calendar": true, "patients": true, "reports": true, "patient_portal": true, "notifications": true}',
   2),
  ('Business',     'business',     NULL, NULL, 79.00,
   '{"appointments": true, "calendar": true, "patients": true, "reports": true, "patient_portal": true, "notifications": true, "chat": true, "whatsapp": true, "advanced_reports": true}',
   3),
  ('Enterprise',   'enterprise',   NULL, NULL, 0,
   '{"all": true, "custom_sla": true, "dedicated_support": true}',
   4)
ON CONFLICT (code) DO NOTHING;

-- Specialties
INSERT INTO specialties (name, name_ar) VALUES
  ('General Practice', 'طب عام'),
  ('Dentistry',        'طب أسنان'),
  ('Pediatrics',       'طب أطفال'),
  ('Dermatology',      'جلدية'),
  ('Gynecology',       'نسائية'),
  ('Laboratory',       'مختبر'),
  ('Orthopedics',      'عظام'),
  ('ENT',              'أنف وأذن وحنجرة'),
  ('Ophthalmology',    'عيون'),
  ('Cardiology',       'قلب'),
  ('Neurology',        'أعصاب'),
  ('Psychiatry',       'طب نفسي')
ON CONFLICT DO NOTHING;
