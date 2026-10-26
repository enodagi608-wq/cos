-- Run only against the disposable local Supabase database after migrations 37-42.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(3);

INSERT INTO auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  ('92000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'boundary-support@example.test', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now()),
  ('92000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'boundary-admin@example.test', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now()),
  ('92000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'boundary-owner@example.test', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now());

INSERT INTO public.users (id, auth_uid, email, display_name)
VALUES
  ('12000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000001', 'boundary-support@example.test', 'Boundary Support'),
  ('12000000-0000-4000-8000-000000000002', '92000000-0000-4000-8000-000000000002', 'boundary-admin@example.test', 'Boundary Admin'),
  ('12000000-0000-4000-8000-000000000003', '92000000-0000-4000-8000-000000000003', 'boundary-owner@example.test', 'Boundary Owner');

INSERT INTO public.platform_staff (user_id, role, status)
VALUES
  ('12000000-0000-4000-8000-000000000001', 'support', 'active'),
  ('12000000-0000-4000-8000-000000000002', 'super_admin', 'active');
INSERT INTO public.clinics (id, name, slug)
VALUES ('32000000-0000-4000-8000-000000000001', 'Boundary Clinic', 'boundary-clinic-test');
INSERT INTO public.clinic_users (clinic_id, user_id, role, is_owner, status)
VALUES ('32000000-0000-4000-8000-000000000001', '12000000-0000-4000-8000-000000000003', 'owner', TRUE, 'active');
INSERT INTO public.patients (id, clinic_id, first_name, last_name, phone, email)
VALUES ('52000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000001', 'Test', 'Patient', '+96155555555', 'boundary-patient@example.test');

CREATE TEMP TABLE support_role_test_state (request_id UUID, grant_id UUID);
GRANT SELECT, INSERT, UPDATE ON TABLE pg_temp.support_role_test_state TO authenticated;

SELECT pg_catalog.set_config('request.jwt.claim.sub', '92000000-0000-4000-8000-000000000001', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"92000000-0000-4000-8000-000000000001","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;
INSERT INTO pg_temp.support_role_test_state (request_id)
SELECT public.create_support_access_request(
  '32000000-0000-4000-8000-000000000001',
  '52000000-0000-4000-8000-000000000001', NULL,
  'Test support role boundary', ARRAY['patient_demographics'],
  pg_catalog.clock_timestamp(), pg_catalog.clock_timestamp() + INTERVAL '30 minutes', ARRAY['read']
);

RESET ROLE;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '92000000-0000-4000-8000-000000000003', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"92000000-0000-4000-8000-000000000003","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;
UPDATE pg_temp.support_role_test_state AS state_row
SET grant_id = (public.decide_support_access_request(state_row.request_id, TRUE)->>'grant_id')::UUID;

RESET ROLE;
-- Simulate corrupted/stale grant metadata bound to Super Admin. The request
-- creation and case-read RPCs must still refuse this identity in the database.
UPDATE public.support_access_grants
SET support_user_id = '12000000-0000-4000-8000-000000000002'
WHERE id = (SELECT grant_id FROM pg_temp.support_role_test_state);

SELECT pg_catalog.set_config('request.jwt.claim.sub', '92000000-0000-4000-8000-000000000002', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"92000000-0000-4000-8000-000000000002","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;
SELECT extensions.throws_ok(
  $$SELECT public.create_support_access_request(
      '32000000-0000-4000-8000-000000000001',
      '52000000-0000-4000-8000-000000000001', NULL,
      'Admin must not create a support grant', ARRAY['patient_demographics'],
      pg_catalog.clock_timestamp(), pg_catalog.clock_timestamp() + INTERVAL '30 minutes', ARRAY['read']
    )$$,
  '42501', NULL, 'Super Admin cannot create a patient-data support request'
);
SELECT extensions.throws_ok(
  $$SELECT public.read_support_patient_case(
      (SELECT grant_id FROM pg_temp.support_role_test_state),
      '52000000-0000-4000-8000-000000000001'
    )$$,
  '42501', NULL, 'Super Admin cannot redeem a grant even if grant metadata is misbound'
);
SELECT extensions.ok(
  NOT pg_catalog.has_function_privilege(
    'authenticated',
    'private.read_support_patient_case_unchecked(UUID,UUID)',
    'EXECUTE'
  ),
  'authenticated users cannot invoke the private case reader directly'
);

RESET ROLE;
SELECT * FROM extensions.finish();
ROLLBACK;
