-- Run only against the disposable local database.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(18);

INSERT INTO auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  ('94000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'directory-owner@example.test', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now()),
  ('94000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'directory-reception@example.test', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now()),
  ('94000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'directory-doctor@example.test', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now()),
  ('94000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'directory-platform@example.test', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now());

INSERT INTO public.users (id, auth_uid, email, display_name)
VALUES
  ('14000000-0000-4000-8000-000000000001', '94000000-0000-4000-8000-000000000001', 'directory-owner@example.test', 'Directory Owner'),
  ('14000000-0000-4000-8000-000000000002', '94000000-0000-4000-8000-000000000002', 'directory-reception@example.test', 'Directory Reception'),
  ('14000000-0000-4000-8000-000000000003', '94000000-0000-4000-8000-000000000003', 'directory-doctor@example.test', 'Directory Doctor'),
  ('14000000-0000-4000-8000-000000000004', '94000000-0000-4000-8000-000000000004', 'directory-platform@example.test', 'Directory Platform');

INSERT INTO public.clinics (id, name, slug)
VALUES
  ('34000000-0000-4000-8000-000000000001', 'Directory Clinic A', 'directory-clinic-a-test'),
  ('34000000-0000-4000-8000-000000000002', 'Directory Clinic B', 'directory-clinic-b-test');

INSERT INTO public.clinic_users (clinic_id, user_id, role, is_owner, status)
VALUES
  ('34000000-0000-4000-8000-000000000001', '14000000-0000-4000-8000-000000000001', 'owner', TRUE, 'active'),
  ('34000000-0000-4000-8000-000000000001', '14000000-0000-4000-8000-000000000002', 'receptionist', FALSE, 'active'),
  ('34000000-0000-4000-8000-000000000001', '14000000-0000-4000-8000-000000000003', 'doctor', FALSE, 'active'),
  ('34000000-0000-4000-8000-000000000002', '14000000-0000-4000-8000-000000000001', 'owner', FALSE, 'active');

INSERT INTO public.platform_staff (user_id, role, status)
VALUES ('14000000-0000-4000-8000-000000000004', 'super_admin', 'active');

INSERT INTO public.patients (id, clinic_id, first_name, last_name, name, phone, email, national_id, notes)
VALUES
  ('54000000-0000-4000-8000-000000000001', '34000000-0000-4000-8000-000000000001', 'Alice', 'Able', 'Alice Able', '+96170000001', 'alice@example.test', 'NID-A', 'PRIVATE NOTE A'),
  ('54000000-0000-4000-8000-000000000002', '34000000-0000-4000-8000-000000000001', 'Bob', 'Baker', 'Bob Baker', '+96170000002', 'bob@example.test', 'NID-B', 'PRIVATE NOTE B'),
  ('54000000-0000-4000-8000-000000000003', '34000000-0000-4000-8000-000000000002', 'Alice', 'Other', 'Alice Other', '+96170000003', 'other@example.test', 'NID-C', 'PRIVATE NOTE C');

SELECT pg_catalog.set_config('request.jwt.claim.sub', '94000000-0000-4000-8000-000000000002', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"94000000-0000-4000-8000-000000000002","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;

SELECT extensions.is(
  (SELECT pg_catalog.count(*)::INTEGER FROM public.patients), 0,
  'receptionists cannot read the mixed patient base table'
);
SELECT extensions.ok(
  (public.list_reception_patient_directory('34000000-0000-4000-8000-000000000001')->>'total')::INTEGER = 2,
  'receptionists can list only their clinic directory entries'
);
SELECT extensions.is(
  (public.list_reception_patient_directory('34000000-0000-4000-8000-000000000001')->'data'->0->>'name'),
  'Alice Able', 'directory search returns the matching patient name'
);
SELECT extensions.ok(
  NOT ((public.list_reception_patient_directory('34000000-0000-4000-8000-000000000001')->'data'->0) ? 'notes')
  AND NOT ((public.list_reception_patient_directory('34000000-0000-4000-8000-000000000001')->'data'->0) ? 'national_id')
  AND (SELECT pg_catalog.count(*) FROM pg_catalog.jsonb_object_keys(
    public.list_reception_patient_directory('34000000-0000-4000-8000-000000000001')->'data'->0
  )) = 7,
  'directory projection omits clinical notes and national identifiers'
);
SELECT extensions.is(
  (public.list_reception_patient_directory('34000000-0000-4000-8000-000000000001', 'Alice')->>'total')::INTEGER,
  1, 'directory search supports minimum necessary name lookup'
);
SELECT extensions.is(
  (public.list_reception_patient_directory(
    '34000000-0000-4000-8000-000000000001', NULL, 'all', 0, 100,
    ARRAY['54000000-0000-4000-8000-000000000003'::UUID]
  )->>'total')::INTEGER,
  0, 'a directory lookup cannot return a different clinic patient'
);
SELECT extensions.ok(
  NOT pg_catalog.has_function_privilege('anon', 'public.list_reception_patient_directory(uuid,text,text,integer,integer,uuid[])', 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('service_role', 'public.list_reception_patient_directory(uuid,text,text,integer,integer,uuid[])', 'EXECUTE'),
  'only authenticated callers may invoke the directory projection'
);
SELECT extensions.throws_ok(
  $$INSERT INTO public.patients (clinic_id, first_name, last_name, name, notes)
    VALUES ('34000000-0000-4000-8000-000000000001', 'Raw', 'Insert', 'Raw Insert', 'not allowed')$$,
  '42501', NULL, 'receptionists cannot insert directly into the sensitive base table'
);
UPDATE public.patients SET notes = 'DIRECT UPDATE ATTEMPT' WHERE id = '54000000-0000-4000-8000-000000000001';
RESET ROLE;
SELECT extensions.is(
  (SELECT notes FROM public.patients WHERE id = '54000000-0000-4000-8000-000000000001'),
  'PRIVATE NOTE A', 'direct receptionist update cannot change sensitive patient fields'
);

SELECT pg_catalog.set_config('request.jwt.claim.sub', '94000000-0000-4000-8000-000000000002', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"94000000-0000-4000-8000-000000000002","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;
SELECT extensions.lives_ok(
  $$SELECT public.create_reception_patient('34000000-0000-4000-8000-000000000001', 'New Patient', '+96170000004', 'new@example.test')$$,
  'receptionists can create patients through the restricted registration function'
);
SELECT extensions.throws_ok(
  $$SELECT public.create_reception_patient('34000000-0000-4000-8000-000000000001', 'Duplicate', '+96170000001', NULL)$$,
  '23505', NULL, 'restricted registration rejects duplicate clinic contacts'
);
SELECT extensions.lives_ok(
  $$SELECT public.update_reception_patient(
    '34000000-0000-4000-8000-000000000001',
    '54000000-0000-4000-8000-000000000001',
    '{"phone":"+96170000999"}'::JSONB
  )$$,
  'receptionists can update permitted directory fields'
);
SELECT extensions.throws_ok(
  $$SELECT public.update_reception_patient(
    '34000000-0000-4000-8000-000000000001',
    '54000000-0000-4000-8000-000000000001',
    '{"notes":"unauthorized"}'::JSONB
  )$$,
  '22023', NULL, 'receptionist update RPC rejects clinical and unlisted fields'
);
RESET ROLE;
SELECT extensions.ok(
  (SELECT NOT consent_for_contact AND NOT consent_for_treatment AND NOT consent_for_data_processing
   FROM public.patients WHERE clinic_id = '34000000-0000-4000-8000-000000000001' AND email = 'new@example.test'),
  'reception registration does not infer patient consent'
);
SELECT extensions.ok(
  (SELECT phone = '+96170000999' AND notes = 'PRIVATE NOTE A'
   FROM public.patients WHERE id = '54000000-0000-4000-8000-000000000001'),
  'restricted update changes directory contact without changing clinical notes'
);

SELECT pg_catalog.set_config('request.jwt.claim.sub', '94000000-0000-4000-8000-000000000003', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"94000000-0000-4000-8000-000000000003","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;
SELECT extensions.throws_ok(
  $$SELECT public.list_reception_patient_directory('34000000-0000-4000-8000-000000000001')$$,
  '42501', NULL, 'doctors cannot use the receptionist directory endpoint'
);
RESET ROLE;

SELECT pg_catalog.set_config('request.jwt.claim.sub', '94000000-0000-4000-8000-000000000004', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"94000000-0000-4000-8000-000000000004","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;
SELECT extensions.throws_ok(
  $$SELECT public.list_reception_patient_directory('34000000-0000-4000-8000-000000000001')$$,
  '42501', NULL, 'platform administrators cannot use the receptionist directory endpoint'
);
RESET ROLE;

SELECT extensions.ok(
  (SELECT pg_catalog.count(*) FROM public.data_access_logs WHERE clinic_id = '34000000-0000-4000-8000-000000000001' AND user_id = '14000000-0000-4000-8000-000000000002' AND entity_type = 'patient') >= 4,
  'directory reads and writes append patient access audit records'
);

SELECT * FROM extensions.finish();
ROLLBACK;
