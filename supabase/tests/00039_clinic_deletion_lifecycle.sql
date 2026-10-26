-- Run only against the disposable local Supabase database.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(14);

INSERT INTO auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  ('93000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'deletion-owner-a@example.test', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now()),
  ('93000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'deletion-owner-b@example.test', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now()),
  ('93000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'deletion-platform@example.test', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now());

INSERT INTO public.users (id, auth_uid, email, display_name)
VALUES
  ('13000000-0000-4000-8000-000000000001', '93000000-0000-4000-8000-000000000001', 'deletion-owner-a@example.test', 'Deletion Owner A'),
  ('13000000-0000-4000-8000-000000000002', '93000000-0000-4000-8000-000000000002', 'deletion-owner-b@example.test', 'Deletion Owner B'),
  ('13000000-0000-4000-8000-000000000003', '93000000-0000-4000-8000-000000000003', 'deletion-platform@example.test', 'Deletion Platform');

INSERT INTO public.clinics (id, name, slug)
VALUES
  ('33000000-0000-4000-8000-000000000001', 'Deletion Clinic A', 'deletion-clinic-a-test'),
  ('33000000-0000-4000-8000-000000000002', 'Deletion Clinic B', 'deletion-clinic-b-test');
INSERT INTO public.clinic_users (clinic_id, user_id, role, is_owner, status)
VALUES
  ('33000000-0000-4000-8000-000000000001', '13000000-0000-4000-8000-000000000001', 'owner', TRUE, 'active'),
  ('33000000-0000-4000-8000-000000000002', '13000000-0000-4000-8000-000000000002', 'owner', TRUE, 'active');
INSERT INTO public.platform_staff (user_id, role, status)
VALUES ('13000000-0000-4000-8000-000000000003', 'super_admin', 'active');

SELECT pg_catalog.set_config('request.jwt.claim.sub', '93000000-0000-4000-8000-000000000001', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"93000000-0000-4000-8000-000000000001","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;
SELECT extensions.is(
  public.consume_privacy_operation_rate_limit('clinic_export'), TRUE,
  'first owner export operation is within the database rate limit'
);
SELECT extensions.is(
  public.consume_privacy_operation_rate_limit('clinic_export'), TRUE,
  'second owner export operation is within the database rate limit'
);
SELECT extensions.is(
  public.consume_privacy_operation_rate_limit('clinic_export'), FALSE,
  'third owner export operation is rate limited'
);

INSERT INTO public.clinic_deletion_requests (clinic_id, requested_by_user_id, reason_code)
VALUES ('33000000-0000-4000-8000-000000000001', '13000000-0000-4000-8000-000000000001', 'clinic_closure');
SELECT extensions.is(
  (SELECT status FROM public.clinic_deletion_requests WHERE clinic_id = '33000000-0000-4000-8000-000000000001'),
  'pending_legal_review', 'owner request remains pending legal review rather than claiming deletion'
);
SELECT extensions.is(
  (SELECT count(*)::INTEGER FROM public.clinic_deletion_events WHERE clinic_id = '33000000-0000-4000-8000-000000000001'),
  1, 'deletion intake automatically records an append-only request event'
);
SELECT extensions.throws_ok(
  $$INSERT INTO public.clinic_deletion_requests (clinic_id, requested_by_user_id, reason_code)
    VALUES ('33000000-0000-4000-8000-000000000002', '13000000-0000-4000-8000-000000000001', 'other')$$,
  '42501', NULL, 'Clinic A owner cannot request deletion for Clinic B'
);
SELECT extensions.throws_ok(
  $$UPDATE public.clinic_deletion_requests SET status = 'completed' WHERE clinic_id = '33000000-0000-4000-8000-000000000001'$$,
  '42501', NULL, 'clinic owner cannot mark a deletion request completed'
);
SELECT extensions.is(
  public.consume_privacy_operation_rate_limit('not_a_real_operation'), FALSE,
  'unknown privacy rate-limit operations are rejected'
);
SELECT extensions.is(
  public.consume_privacy_operation_rate_limit(NULL), FALSE,
  'null privacy rate-limit operations fail closed'
);
RESET ROLE;

SELECT pg_catalog.set_config('request.jwt.claim.sub', '93000000-0000-4000-8000-000000000002', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"93000000-0000-4000-8000-000000000002","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;
SELECT extensions.is(
  (SELECT count(*)::INTEGER FROM public.clinic_deletion_requests WHERE clinic_id = '33000000-0000-4000-8000-000000000001'),
  0, 'Clinic B owner cannot read Clinic A deletion request'
);
RESET ROLE;

SELECT pg_catalog.set_config('request.jwt.claim.sub', '93000000-0000-4000-8000-000000000003', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"93000000-0000-4000-8000-000000000003","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;
SELECT extensions.is(
  (SELECT count(*)::INTEGER FROM public.clinic_deletion_requests),
  0, 'platform administrator cannot read clinic deletion requests'
);
SELECT extensions.is(
  (WITH attempts AS MATERIALIZED (
     SELECT ordinal, public.consume_privacy_operation_rate_limit('admin_support_request') AS allowed
     FROM pg_catalog.generate_series(1, 10) AS ordinal
     ORDER BY ordinal
   ) SELECT pg_catalog.count(*)::INTEGER FROM attempts WHERE allowed),
  10, 'support request database rate limit allows the configured ten daily requests'
);
SELECT extensions.is(
  public.consume_privacy_operation_rate_limit('admin_support_request'), FALSE,
  'support request database rate limit rejects the next request atomically'
);
RESET ROLE;

SET LOCAL ROLE service_role;
SELECT extensions.throws_ok(
  $$UPDATE public.clinic_deletion_events SET details = '{}'::jsonb WHERE clinic_id = '33000000-0000-4000-8000-000000000001'$$,
  '55000', 'Clinic deletion events are immutable', 'even service_role cannot edit deletion event history through DML'
);

SELECT * FROM extensions.finish();
ROLLBACK;
