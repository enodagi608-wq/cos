-- COS Development & Staging Seed Data
-- Only for development/staging QA. Never run test accounts in live production.
-- Run `npm run db:seed:examples` (with SUPABASE_SERVICE_ROLE_KEY) to provision Supabase Auth logins for all 8 roles.

BEGIN;

-- 1. Organization & Lebanon Placeholder Clinic (Cedars Care Clinic — Hamra, Beirut)
INSERT INTO organizations (id, name, slug, email, phone, country, status)
VALUES (
  '10000000-0000-4000-8000-000000000001',
  'Cedars Care Healthcare Group',
  'cedars-care-group',
  'info@cedarscare-demo.lb',
  '+961 1 350 420',
  'Lebanon',
  'active'
)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  email = EXCLUDED.email,
  phone = EXCLUDED.phone,
  country = EXCLUDED.country,
  status = 'active';

INSERT INTO clinics (
  id, organization_id, name, slug, email, phone, whatsapp_phone,
  country, governorate, area, city, address, timezone, currency, language,
  languages, map_lat, map_lng, about, status, registration_status,
  is_demo, is_published, setup_completion, slot_interval_minutes, cancellation_window_minutes
)
VALUES (
  '20000000-0000-4000-8000-000000000001',
  (SELECT id FROM organizations WHERE slug = 'cedars-care-group'),
  'Cedars Care Clinic',
  'cedars-care-beirut',
  'info@cedarscare-demo.lb',
  '+961 1 350 420',
  '+961 3 350 420',
  'Lebanon',
  'beirut',
  'Hamra',
  'Hamra',
  'Hamra Street, Building 42, Beirut, Lebanon',
  'Asia/Beirut',
  'USD',
  'ar',
  ARRAY['ar', 'en', 'fr'],
  33.8966,
  35.4823,
  'Verified multidisciplinary Lebanese medical center in Hamra, Beirut offering cardiology, general medicine, and preventive care with bilingual support and instant online booking.',
  'active',
  'active',
  TRUE,
  TRUE,
  100,
  15,
  120
)
ON CONFLICT (slug) DO UPDATE SET
  country = 'Lebanon',
  governorate = 'beirut',
  area = 'Hamra',
  city = 'Hamra',
  timezone = 'Asia/Beirut',
  map_lat = 33.8966,
  map_lng = 35.4823,
  status = 'active',
  registration_status = 'active',
  is_demo = TRUE,
  is_published = TRUE,
  setup_completion = 100;

-- 2. Example Platform & Clinic Users (links auth_uid automatically if auth.users row already exists)
INSERT INTO users (id, auth_uid, email, phone, display_name, status, registration_status, preferred_language, governorate, area, city, location_lat, location_lng)
SELECT
  v.id::uuid,
  au.id,
  v.email,
  v.phone,
  v.display_name,
  'active',
  'active',
  'ar',
  'beirut',
  'Hamra',
  'Hamra',
  33.8966,
  35.4823
FROM (VALUES
  ('00000000-0000-4000-8000-000000000001', 'superadmin@cos-demo.lb', '+961 70 100 001', 'Tariq Mansour'),
  ('00000000-0000-4000-8000-000000000002', 'support@cos-demo.lb',    '+961 70 100 002', 'Lina Darwish'),
  ('00000000-0000-4000-8000-000000000003', 'owner@cos-demo.lb',      '+961 70 100 003', 'Nadia Karam'),
  ('00000000-0000-4000-8000-000000000004', 'manager@cos-demo.lb',    '+961 70 100 004', 'Rami Farah'),
  ('00000000-0000-4000-8000-000000000005', 'doctor@cos-demo.lb',     '+961 70 100 005', 'Dr. Karim Haddad'),
  ('00000000-0000-4000-8000-000000000006', 'reception@cos-demo.lb',  '+961 70 100 006', 'Sara Chahine'),
  ('00000000-0000-4000-8000-000000000007', 'nurse@cos-demo.lb',      '+961 70 100 007', 'Jana Nassar')
) AS v(id, email, phone, display_name)
LEFT JOIN auth.users au ON lower(au.email) = lower(v.email)
ON CONFLICT (email) DO UPDATE SET
  auth_uid = COALESCE(EXCLUDED.auth_uid, users.auth_uid),
  display_name = EXCLUDED.display_name,
  phone = EXCLUDED.phone,
  status = 'active',
  registration_status = 'active';

-- 3. Platform Roles (super_admin, support)
INSERT INTO platform_staff (user_id, role, status)
VALUES
  ((SELECT id FROM users WHERE email = 'superadmin@cos-demo.lb'), 'super_admin'::user_role, 'active'),
  ((SELECT id FROM users WHERE email = 'support@cos-demo.lb'),    'support'::user_role,     'active')
ON CONFLICT (user_id) DO UPDATE SET
  role = EXCLUDED.role,
  status = 'active';

-- 4. Clinic Staff Roles (owner, manager, doctor, receptionist, nurse)
INSERT INTO clinic_users (clinic_id, user_id, role, is_owner, status, joined_at)
VALUES
  ((SELECT id FROM clinics WHERE slug = 'cedars-care-beirut'), (SELECT id FROM users WHERE email = 'owner@cos-demo.lb'),     'owner'::user_role,        TRUE,  'active', now()),
  ((SELECT id FROM clinics WHERE slug = 'cedars-care-beirut'), (SELECT id FROM users WHERE email = 'manager@cos-demo.lb'),   'manager'::user_role,      FALSE, 'active', now()),
  ((SELECT id FROM clinics WHERE slug = 'cedars-care-beirut'), (SELECT id FROM users WHERE email = 'doctor@cos-demo.lb'),    'doctor'::user_role,       FALSE, 'active', now()),
  ((SELECT id FROM clinics WHERE slug = 'cedars-care-beirut'), (SELECT id FROM users WHERE email = 'reception@cos-demo.lb'), 'receptionist'::user_role, FALSE, 'active', now()),
  ((SELECT id FROM clinics WHERE slug = 'cedars-care-beirut'), (SELECT id FROM users WHERE email = 'nurse@cos-demo.lb'),     'nurse'::user_role,        FALSE, 'active', now())
ON CONFLICT (clinic_id, user_id) DO UPDATE SET
  role = EXCLUDED.role,
  is_owner = EXCLUDED.is_owner,
  status = 'active';

-- 5. Clinic Subscription & Settings
INSERT INTO clinic_subscriptions (clinic_id, plan_id, status, billing_interval, current_period_start, current_period_end, created_by)
SELECT
  c.id,
  p.id,
  'active',
  'monthly',
  now(),
  now() + INTERVAL '30 days',
  u.id
FROM clinics c
JOIN plans p ON p.slug = 'professional'
LEFT JOIN users u ON u.email = 'owner@cos-demo.lb'
WHERE c.slug = 'cedars-care-beirut'
ON CONFLICT (clinic_id) DO NOTHING;

INSERT INTO subscriptions (clinic_id, plan_id, status, current_period_end)
SELECT
  c.id,
  sp.id,
  'active',
  now() + INTERVAL '30 days'
FROM clinics c
JOIN subscription_plans sp ON sp.code = 'professional'
WHERE c.slug = 'cedars-care-beirut'
ON CONFLICT (clinic_id) DO NOTHING;

INSERT INTO clinic_communication_settings (
  clinic_id, reminder_enabled, reminder_lead_times, reminder_channels,
  send_confirmation, send_cancellation, send_reschedule, send_status_whatsapp
)
VALUES (
  (SELECT id FROM clinics WHERE slug = 'cedars-care-beirut'),
  TRUE,
  ARRAY[1440, 120],
  ARRAY['email'::notification_channel, 'whatsapp'::notification_channel],
  TRUE, TRUE, TRUE, TRUE
)
ON CONFLICT (clinic_id) DO NOTHING;

INSERT INTO appointment_sequences (clinic_id, year, last_number)
VALUES (
  (SELECT id FROM clinics WHERE slug = 'cedars-care-beirut'),
  EXTRACT(YEAR FROM now())::INTEGER,
  2
)
ON CONFLICT (clinic_id, year) DO NOTHING;

-- 6. Working Hours (Mon-Sat 08:00-18:00, Sun closed)
INSERT INTO working_hours (clinic_id, day_of_week, start_time, end_time, is_active)
SELECT
  (SELECT id FROM clinics WHERE slug = 'cedars-care-beirut'),
  day, '08:00'::TIME, '18:00'::TIME, (day <> 0)
FROM (VALUES (0), (1), (2), (3), (4), (5), (6)) AS days(day)
ON CONFLICT (clinic_id, day_of_week) DO UPDATE SET
  start_time = EXCLUDED.start_time,
  end_time = EXCLUDED.end_time,
  is_active = EXCLUDED.is_active;

-- 7. Doctors & Doctor Schedules
INSERT INTO doctors (id, clinic_id, user_id, specialty_id, name, license_number, bio, years_experience, languages, status, color, is_public)
VALUES
  (
    '30000000-0000-4000-8000-000000000001',
    (SELECT id FROM clinics WHERE slug = 'cedars-care-beirut'),
    (SELECT id FROM users WHERE email = 'doctor@cos-demo.lb'),
    (SELECT id FROM specialties WHERE name = 'Cardiology' LIMIT 1),
    'Dr. Karim Haddad',
    'LB-MED-4012',
    'Consultant cardiologist with 12 years of clinical experience in preventive cardiology and ECG diagnostics.',
    12,
    ARRAY['ar', 'en', 'fr'],
    'active',
    '#0E7A8B',
    TRUE
  ),
  (
    '30000000-0000-4000-8000-000000000002',
    (SELECT id FROM clinics WHERE slug = 'cedars-care-beirut'),
    NULL,
    (SELECT id FROM specialties WHERE name = 'General Practice' LIMIT 1),
    'Dr. Maya Khoury',
    'LB-MED-5189',
    'Family medicine specialist focused on primary care, preventive checkups, and chronic care coordination.',
    9,
    ARRAY['ar', 'en'],
    'active',
    '#2563EB',
    TRUE
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO doctor_working_hours (doctor_id, day_of_week, start_time, end_time, is_active)
SELECT
  d.id,
  days.day,
  '09:00'::TIME,
  '17:00'::TIME,
  (days.day <> 0)
FROM doctors d
CROSS JOIN (VALUES (0), (1), (2), (3), (4), (5), (6)) AS days(day)
WHERE d.id IN ('30000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002')
ON CONFLICT (doctor_id, day_of_week) DO NOTHING;

-- 8. Services & Doctor-Service Mapping
INSERT INTO services (id, clinic_id, name, name_ar, description, duration_minutes, price, color, active, is_public)
VALUES
  ('40000000-0000-4000-8000-000000000001', (SELECT id FROM clinics WHERE slug = 'cedars-care-beirut'), 'Cardiology Consultation', 'استشارة قلبية', 'Comprehensive cardiovascular examination, blood pressure check, and treatment plan.', 30, 60.00, '#0E7A8B', TRUE, TRUE),
  ('40000000-0000-4000-8000-000000000002', (SELECT id FROM clinics WHERE slug = 'cedars-care-beirut'), 'General Medical Checkup', 'فحص طبي عام', 'Full primary care evaluation and vital signs review.', 30, 40.00, '#10B981', TRUE, TRUE),
  ('40000000-0000-4000-8000-000000000003', (SELECT id FROM clinics WHERE slug = 'cedars-care-beirut'), 'Follow-up Visit', 'زيارة متابعة', 'Post-consultation review of lab results and medication response.', 20, 30.00, '#6366F1', TRUE, TRUE),
  ('40000000-0000-4000-8000-000000000004', (SELECT id FROM clinics WHERE slug = 'cedars-care-beirut'), 'ECG & Cardiac Screening', 'تخطيط وفحص القلب', '12-lead ECG screening with immediate physician review.', 45, 75.00, '#F59E0B', TRUE, TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO doctor_services (doctor_id, service_id)
VALUES
  ('30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001'),
  ('30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000003'),
  ('30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000004'),
  ('30000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000002'),
  ('30000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000003')
ON CONFLICT (doctor_id, service_id) DO NOTHING;

-- 9. Sample Patients (Zeina Moussa linked to patient@cos-demo.lb + Walid Abi Khalil)
INSERT INTO patients (
  id, clinic_id, first_name, last_name, name, phone, email, auth_uid,
  gender, date_of_birth, governorate, area, city,
  consent_for_treatment, consent_for_data_processing, consent_for_contact, status
)
VALUES
  (
    '50000000-0000-4000-8000-000000000001',
    (SELECT id FROM clinics WHERE slug = 'cedars-care-beirut'),
    'Zeina', 'Moussa', 'Zeina Moussa',
    '+961 71 200 101', 'patient@cos-demo.lb',
    (SELECT id FROM auth.users WHERE lower(email) = 'patient@cos-demo.lb' LIMIT 1),
    'female', '1992-05-14', 'beirut', 'Hamra', 'Hamra',
    TRUE, TRUE, TRUE, 'active'
  ),
  (
    '50000000-0000-4000-8000-000000000002',
    (SELECT id FROM clinics WHERE slug = 'cedars-care-beirut'),
    'Walid', 'Abi Khalil', 'Walid Abi Khalil',
    '+961 76 300 202', 'walid.sample@cedarscare-demo.lb',
    NULL,
    'male', '1986-11-03', 'beirut', 'Verdun', 'Verdun',
    TRUE, TRUE, TRUE, 'active'
  )
ON CONFLICT (id) DO UPDATE SET
  auth_uid = COALESCE(EXCLUDED.auth_uid, patients.auth_uid);

INSERT INTO patient_profiles (
  patient_id, blood_type, allergies, chronic_conditions,
  emergency_contact_name, emergency_contact_phone, insurance_provider, insurance_number
)
VALUES (
  '50000000-0000-4000-8000-000000000001',
  'O+',
  ARRAY['Penicillin'],
  ARRAY['Mild Asthma'],
  'Samir Moussa',
  '+961 3 200 102',
  'Bankers Assurance Lebanon',
  'BAL-994120'
)
ON CONFLICT (patient_id) DO NOTHING;

-- 10. Sample Upcoming & Past Appointments (ready for Patient Portal & QR Check-In)
INSERT INTO appointments (
  id, appointment_number, clinic_id, doctor_id, patient_id, service_id,
  status, start_time, end_time, timezone, source, confirmation_token, confirmed_at, notes, created_by
)
VALUES
  (
    '60000000-0000-4000-8000-000000000001',
    'APT-DEMO-2026-0001',
    (SELECT id FROM clinics WHERE slug = 'cedars-care-beirut'),
    '30000000-0000-4000-8000-000000000001',
    '50000000-0000-4000-8000-000000000001',
    '40000000-0000-4000-8000-000000000001',
    'confirmed',
    date_trunc('day', now()) + INTERVAL '1 day 08:00 hours',
    date_trunc('day', now()) + INTERVAL '1 day 08:30 hours',
    'Asia/Beirut',
    'online',
    'cedars-demo-qr-confirm-2026',
    now(),
    'Annual preventive cardiology consultation.',
    (SELECT id FROM users WHERE email = 'reception@cos-demo.lb')
  ),
  (
    '60000000-0000-4000-8000-000000000002',
    'APT-DEMO-2026-0002',
    (SELECT id FROM clinics WHERE slug = 'cedars-care-beirut'),
    '30000000-0000-4000-8000-000000000002',
    '50000000-0000-4000-8000-000000000001',
    '40000000-0000-4000-8000-000000000002',
    'completed',
    date_trunc('day', now()) - INTERVAL '7 days' + INTERVAL '09:00 hours',
    date_trunc('day', now()) - INTERVAL '7 days' + INTERVAL '09:30 hours',
    'Asia/Beirut',
    'reception',
    'cedars-demo-qr-past-2026',
    now() - INTERVAL '7 days',
    'Routine checkup completed.',
    (SELECT id FROM users WHERE email = 'reception@cos-demo.lb')
  )
ON CONFLICT (id) DO NOTHING;

COMMIT;
