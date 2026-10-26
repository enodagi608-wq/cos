-- Run only against the disposable local Supabase database.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(16);

INSERT INTO auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  ('92000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'scope-owner@example.test', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now()),
  ('92000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'scope-doctor@example.test', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now()),
  ('92000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'scope-receptionist@example.test', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now()),
  ('92000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'scope-admin@example.test', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now());

INSERT INTO public.users (id, auth_uid, email, display_name)
VALUES
  ('12000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000001', 'scope-owner@example.test', 'Scope Owner'),
  ('12000000-0000-4000-8000-000000000002', '92000000-0000-4000-8000-000000000002', 'scope-doctor@example.test', 'Scope Doctor'),
  ('12000000-0000-4000-8000-000000000003', '92000000-0000-4000-8000-000000000003', 'scope-receptionist@example.test', 'Scope Receptionist'),
  ('12000000-0000-4000-8000-000000000004', '92000000-0000-4000-8000-000000000004', 'scope-admin@example.test', 'Scope Platform Admin');

INSERT INTO public.clinics (id, name, slug)
VALUES
  ('32000000-0000-4000-8000-000000000001', 'Scope Clinic A', 'scope-clinic-a-test'),
  ('32000000-0000-4000-8000-000000000002', 'Scope Clinic B', 'scope-clinic-b-test');

INSERT INTO public.clinic_users (clinic_id, user_id, role, is_owner, status)
VALUES
  ('32000000-0000-4000-8000-000000000001', '12000000-0000-4000-8000-000000000001', 'owner', TRUE, 'active'),
  ('32000000-0000-4000-8000-000000000001', '12000000-0000-4000-8000-000000000002', 'doctor', FALSE, 'active'),
  ('32000000-0000-4000-8000-000000000001', '12000000-0000-4000-8000-000000000003', 'receptionist', FALSE, 'active');
INSERT INTO public.platform_staff (user_id, role, status)
VALUES ('12000000-0000-4000-8000-000000000004', 'super_admin', 'active');

INSERT INTO public.doctors (id, clinic_id, user_id)
VALUES ('42000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000001', '12000000-0000-4000-8000-000000000002');
INSERT INTO public.services (id, clinic_id, name, duration_minutes)
VALUES ('62000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000001', 'Scope Service', 30);

INSERT INTO public.patients (id, clinic_id, first_name, last_name)
VALUES
  ('52000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000001', 'Assigned', 'Patient'),
  ('52000000-0000-4000-8000-000000000002', '32000000-0000-4000-8000-000000000001', 'Unassigned', 'Patient'),
  ('52000000-0000-4000-8000-000000000003', '32000000-0000-4000-8000-000000000002', 'OtherClinic', 'Patient');

INSERT INTO public.patient_profiles (patient_id, blood_type)
VALUES
  ('52000000-0000-4000-8000-000000000001', 'A+'),
  ('52000000-0000-4000-8000-000000000002', 'B+');

SELECT pg_catalog.set_config('request.jwt.claim.sub', '92000000-0000-4000-8000-000000000001', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"92000000-0000-4000-8000-000000000001","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;
INSERT INTO public.appointments (
  id, appointment_number, clinic_id, doctor_id, patient_id, service_id,
  status, start_time, end_time, timezone
)
VALUES (
  '72000000-0000-4000-8000-000000000001', 'SCOPE-TEST-0001',
  '32000000-0000-4000-8000-000000000001',
  '42000000-0000-4000-8000-000000000001',
  '52000000-0000-4000-8000-000000000001',
  '62000000-0000-4000-8000-000000000001',
  'pending', '2030-01-02 10:00:00+00', '2030-01-02 10:30:00+00', 'UTC'
);
RESET ROLE;

INSERT INTO public.attachments (id, clinic_id, patient_id, file_url, file_type, file_size)
VALUES
  ('82000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000001', '52000000-0000-4000-8000-000000000001', 'clinic-a/private-a.pdf', 'application/pdf', 100),
  ('82000000-0000-4000-8000-000000000002', '32000000-0000-4000-8000-000000000001', '52000000-0000-4000-8000-000000000002', 'clinic-a/private-unassigned.pdf', 'application/pdf', 100);

SELECT pg_catalog.set_config('request.jwt.claim.sub', '92000000-0000-4000-8000-000000000002', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"92000000-0000-4000-8000-000000000002","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;
SELECT extensions.is(
  (SELECT pg_catalog.count(*)::INTEGER FROM public.patients),
  1,
  'doctor can see only patients linked to their own clinic appointments'
);
SELECT extensions.is(
  (SELECT pg_catalog.count(*)::INTEGER FROM public.patient_profiles),
  1,
  'doctor can see only in-scope patient profiles'
);
SELECT extensions.is(
  (SELECT pg_catalog.count(*)::INTEGER FROM public.attachments),
  1,
  'doctor can see only in-scope patient attachments'
);
SELECT extensions.is(
  (SELECT pg_catalog.count(*)::INTEGER FROM public.patients WHERE id = '52000000-0000-4000-8000-000000000002'),
  0,
  'doctor cannot read an unrelated patient in the same clinic'
);

RESET ROLE;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '92000000-0000-4000-8000-000000000003', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"92000000-0000-4000-8000-000000000003","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;
SELECT extensions.is(
  (SELECT pg_catalog.count(*)::INTEGER FROM public.patients),
  0,
  'receptionist cannot read the patient base table with clinical fields'
);
SELECT extensions.is(
  (SELECT pg_catalog.count(*)::INTEGER FROM public.patient_profiles),
  0,
  'receptionist cannot read clinical profiles'
);
SELECT extensions.is(
  (SELECT pg_catalog.count(*)::INTEGER FROM public.attachments),
  0,
  'receptionist cannot read clinical attachments'
);

RESET ROLE;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '92000000-0000-4000-8000-000000000001', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"92000000-0000-4000-8000-000000000001","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;
SELECT extensions.is(
  (SELECT pg_catalog.count(*)::INTEGER FROM public.patients WHERE id = '52000000-0000-4000-8000-000000000003'),
  0,
  'Clinic A owner cannot read a Clinic B patient'
);
SELECT extensions.lives_ok(
  $$UPDATE public.patients SET first_name = 'Tampered' WHERE id = '52000000-0000-4000-8000-000000000003'$$,
  'Clinic A update against Clinic B is denied by row filtering'
);
RESET ROLE;
SELECT extensions.is(
  (SELECT first_name FROM public.patients WHERE id = '52000000-0000-4000-8000-000000000003'),
  'OtherClinic',
  'cross-clinic update did not change the target record'
);

SELECT extensions.is(
  (SELECT public FROM storage.buckets WHERE id = 'patient-documents'),
  FALSE,
  'patient documents bucket is private'
);

SELECT pg_catalog.set_config('request.jwt.claim.sub', '92000000-0000-4000-8000-000000000002', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"92000000-0000-4000-8000-000000000002","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;
SELECT extensions.lives_ok(
  $$INSERT INTO storage.objects (bucket_id, name)
    VALUES ('patient-documents', '32000000-0000-4000-8000-000000000001/documents/52000000-0000-4000-8000-000000000001/object-a.pdf')$$,
  'doctor can upload a document for an assigned patient in the same clinic'
);
SELECT extensions.throws_ok(
  $$INSERT INTO storage.objects (bucket_id, name)
    VALUES ('patient-documents', '32000000-0000-4000-8000-000000000001/documents/52000000-0000-4000-8000-000000000002/object-b.pdf')$$,
  '42501', NULL,
  'doctor cannot upload for an unrelated patient'
);
SELECT extensions.throws_ok(
  $$INSERT INTO storage.objects (bucket_id, name)
    VALUES ('patient-documents', '32000000-0000-4000-8000-000000000002/documents/52000000-0000-4000-8000-000000000003/object-c.pdf')$$,
  '42501', NULL,
  'doctor cannot upload into another clinic path'
);
SELECT extensions.throws_ok(
  $$INSERT INTO storage.objects (bucket_id, name)
    VALUES ('patient-documents', 'not-a-uuid/documents/52000000-0000-4000-8000-000000000001/object-d.pdf')$$,
  '42501', NULL,
  'storage rejects malformed clinic path segments'
);
RESET ROLE;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '92000000-0000-4000-8000-000000000004', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"92000000-0000-4000-8000-000000000004","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;
SELECT extensions.is(
  (SELECT pg_catalog.count(*)::INTEGER FROM storage.objects WHERE name = '32000000-0000-4000-8000-000000000001/documents/52000000-0000-4000-8000-000000000001/object-a.pdf'),
  0, 'platform administrator cannot list or download an uploaded private patient document'
);

SELECT * FROM extensions.finish();
ROLLBACK;
