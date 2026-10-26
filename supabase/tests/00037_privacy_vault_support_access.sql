-- Run only against the disposable local Supabase database.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(30);

INSERT INTO auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  ('91000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'privacy-support@example.test', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now()),
  ('91000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'privacy-owner-a@example.test', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now()),
  ('91000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'privacy-owner-b@example.test', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now());

INSERT INTO public.users (id, auth_uid, email, display_name)
VALUES
  ('11000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000001', 'privacy-support@example.test', 'Privacy Support'),
  ('11000000-0000-4000-8000-000000000002', '91000000-0000-4000-8000-000000000002', 'privacy-owner-a@example.test', 'Privacy Owner A'),
  ('11000000-0000-4000-8000-000000000003', '91000000-0000-4000-8000-000000000003', 'privacy-owner-b@example.test', 'Privacy Owner B');

INSERT INTO public.platform_staff (user_id, role, status)
VALUES ('11000000-0000-4000-8000-000000000001', 'support', 'active');

INSERT INTO public.clinics (id, name, slug)
VALUES
  ('31000000-0000-4000-8000-000000000001', 'Privacy Clinic A', 'privacy-clinic-a-test'),
  ('31000000-0000-4000-8000-000000000002', 'Privacy Clinic B', 'privacy-clinic-b-test');

INSERT INTO public.clinic_users (clinic_id, user_id, role, is_owner, status)
VALUES
  ('31000000-0000-4000-8000-000000000001', '11000000-0000-4000-8000-000000000002', 'owner', TRUE, 'active'),
  ('31000000-0000-4000-8000-000000000002', '11000000-0000-4000-8000-000000000003', 'owner', TRUE, 'active');

INSERT INTO public.patients (id, clinic_id, first_name, last_name, phone, email)
VALUES
  ('51000000-0000-4000-8000-000000000001', '31000000-0000-4000-8000-000000000001', 'Mira', 'ClinicA', '+96111111111', 'patient-a@example.test'),
  ('51000000-0000-4000-8000-000000000002', '31000000-0000-4000-8000-000000000002', 'Nour', 'ClinicB', '+96122222222', 'patient-b@example.test'),
  ('51000000-0000-4000-8000-000000000003', '31000000-0000-4000-8000-000000000001', 'Unassigned', 'ClinicA', '+96133333333', 'patient-unassigned@example.test');

INSERT INTO public.medical_records (id, clinic_id, patient_id, record_type, title, content)
VALUES
  ('61000000-0000-4000-8000-000000000001', '31000000-0000-4000-8000-000000000001', '51000000-0000-4000-8000-000000000001', 'consultation', 'Test note', 'Approved private note body'),
  ('61000000-0000-4000-8000-000000000002', '31000000-0000-4000-8000-000000000002', '51000000-0000-4000-8000-000000000002', 'consultation', 'Other clinic note', 'Must never be returned to support A');

INSERT INTO public.support_tickets (id, clinic_id, subject, description, created_by, status, priority)
VALUES ('81000000-0000-4000-8000-000000000001', '31000000-0000-4000-8000-000000000001', 'PRIVATE SUBJECT DATA', 'PRIVATE TICKET BODY', '11000000-0000-4000-8000-000000000002', 'open', 'medium');
INSERT INTO public.support_ticket_messages (id, ticket_id, sender_id, sender_type, body)
VALUES ('82000000-0000-4000-8000-000000000001', '81000000-0000-4000-8000-000000000001', '11000000-0000-4000-8000-000000000002', 'clinic', 'PRIVATE TICKET MESSAGE');
INSERT INTO public.platform_events (id, event_type, severity, message, clinic_id, payload)
VALUES ('83000000-0000-4000-8000-000000000001', 'test_event', 'info', 'PRIVATE EVENT MESSAGE', '31000000-0000-4000-8000-000000000001', '{"private":"PRIVATE EVENT PAYLOAD"}'::JSONB);
INSERT INTO public.impersonation_sessions (id, admin_user_id, target_user_id, clinic_id, reason)
VALUES ('84000000-0000-4000-8000-000000000001', '11000000-0000-4000-8000-000000000001', '11000000-0000-4000-8000-000000000002', '31000000-0000-4000-8000-000000000001', 'PRIVATE IMPERSONATION REASON');

CREATE TEMP TABLE support_test_state (
  request_one UUID,
  grant_one UUID,
  request_two UUID,
  grant_two UUID
);
GRANT SELECT, INSERT, UPDATE ON TABLE pg_temp.support_test_state TO authenticated;

SELECT pg_catalog.set_config('request.jwt.claim.sub', '91000000-0000-4000-8000-000000000001', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"91000000-0000-4000-8000-000000000001","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;

SELECT extensions.ok(
  NOT private.user_has_role('31000000-0000-4000-8000-000000000001', 'super_admin'::public.user_role),
  'platform staff roles do not satisfy clinic super_admin role checks'
);
SELECT extensions.is(
  (SELECT pg_catalog.count(*)::INTEGER FROM public.patients),
  0,
  'platform support cannot directly select patient rows'
);
SELECT extensions.ok(
  (SELECT pg_catalog.count(*) >= 2 FROM public.clinics),
  'platform support can read clinic registration metadata'
);
SELECT extensions.is(
  (SELECT pg_catalog.count(*)::INTEGER FROM public.support_tickets),
  0, 'platform support cannot directly select ticket subjects or descriptions'
);
SELECT extensions.is(
  (SELECT pg_catalog.count(*)::INTEGER FROM public.support_ticket_messages),
  0, 'platform support cannot directly select clinic-submitted ticket messages'
);
SELECT extensions.throws_ok(
  $$SELECT count(*) FROM public.platform_events$$,
  '42501', NULL, 'platform support cannot select raw event messages or payloads'
);
SELECT extensions.ok(
  NOT ((public.list_platform_event_metadata(10)->0) ? 'message')
    AND NOT ((public.list_platform_event_metadata(10)->0) ? 'payload'),
  'platform event metadata endpoint omits free text and payloads'
);
SELECT extensions.throws_ok(
  $$SELECT count(*) FROM public.impersonation_sessions$$,
  '42501', NULL, 'platform support cannot select raw legacy impersonation reasons'
);
SELECT extensions.ok(
  NOT ((public.list_platform_legacy_impersonation_metadata()->0) ? 'reason'),
  'legacy impersonation metadata endpoint omits free-text reasons'
);
SELECT extensions.ok(
  NOT ((public.list_platform_support_ticket_metadata(NULL, 0, 20)->'data'->0) ? 'subject')
    AND NOT ((public.list_platform_support_ticket_metadata(NULL, 0, 20)->'data'->0) ? 'description'),
  'support ticket queue metadata omits subjects and descriptions'
);
SELECT extensions.ok(
  NOT (public.get_platform_support_ticket_context('81000000-0000-4000-8000-000000000001') ? 'subject'),
  'ticket reply context contains only non-content ticket metadata'
);
SELECT extensions.lives_ok(
  $$INSERT INTO pg_temp.support_test_state (request_one)
    SELECT public.create_support_access_request(
      '31000000-0000-4000-8000-000000000001', '51000000-0000-4000-8000-000000000001', NULL, 'Investigate a reported clinic workflow issue',
      ARRAY['patient_demographics','clinical_notes'], pg_catalog.clock_timestamp(),
      pg_catalog.clock_timestamp() + INTERVAL '30 minutes', ARRAY['read']
    )$$,
  'platform support can create a pending scoped request'
);
SELECT extensions.throws_ok(
  $$SELECT public.read_support_patient_case(
      '71000000-0000-4000-8000-000000000001', '51000000-0000-4000-8000-000000000001'
    )$$,
  '42501', NULL,
  'a pending request grants no access'
);

RESET ROLE;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '91000000-0000-4000-8000-000000000003', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"91000000-0000-4000-8000-000000000003","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;
SELECT extensions.throws_ok(
  $$SELECT public.decide_support_access_request(
      (SELECT request_one FROM pg_temp.support_test_state), TRUE
    )$$,
  '42501', NULL,
  'a clinic owner cannot approve another clinic request'
);

RESET ROLE;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '91000000-0000-4000-8000-000000000002', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"91000000-0000-4000-8000-000000000002","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;
SELECT extensions.lives_ok(
  $$UPDATE pg_temp.support_test_state AS state_row
    SET grant_one = (public.decide_support_access_request(state_row.request_one, TRUE)->>'grant_id')::UUID$$,
  'the target clinic owner approves exactly the requested grant'
);
SELECT extensions.is(
  (SELECT status FROM public.support_access_requests WHERE id = (SELECT request_one FROM pg_temp.support_test_state)),
  'approved',
  'owner approval changes the request state'
);

RESET ROLE;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '91000000-0000-4000-8000-000000000001', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"91000000-0000-4000-8000-000000000001","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;
SELECT extensions.is(
  (public.read_support_patient_case(
    (SELECT grant_one FROM pg_temp.support_test_state),
    '51000000-0000-4000-8000-000000000001'
  )->'patient'->>'first_name'),
  'Mira',
  'approved support reads only the selected patient in the approved clinic'
);
SELECT extensions.is(
  (public.read_support_patient_case(
    (SELECT grant_one FROM pg_temp.support_test_state),
    '51000000-0000-4000-8000-000000000001'
  )->'clinical_notes'->0->>'content'),
  'Approved private note body',
  'approved support receives only the explicitly scoped clinical category'
);
SELECT extensions.throws_ok(
  $$SELECT public.read_support_patient_case(
      (SELECT grant_one FROM pg_temp.support_test_state),
      '51000000-0000-4000-8000-000000000003'
    )$$,
  '42501', NULL,
  'an approved grant cannot be reused for a second patient in the same clinic'
);
SELECT extensions.throws_ok(
  $$SELECT public.read_support_patient_case(
      (SELECT grant_one FROM pg_temp.support_test_state),
      '51000000-0000-4000-8000-000000000002'
    )$$,
  '42501', NULL,
  'a Clinic A grant cannot be reused for a Clinic B patient'
);
SELECT extensions.is(
  (SELECT pg_catalog.count(*)::INTEGER FROM public.patients),
  0,
  'support approval does not add direct base-table access'
);
SELECT extensions.throws_ok(
  $$UPDATE public.support_access_grants
    SET categories = ARRAY['patient_demographics','clinical_notes','appointments']
    WHERE id = (SELECT grant_one FROM pg_temp.support_test_state)$$,
  '42501', NULL,
  'support cannot expand an approved grant scope'
);
SELECT extensions.ok(
  (SELECT pg_catalog.count(*) >= 4
   FROM public.support_access_audit_events
   WHERE request_id = (SELECT request_one FROM pg_temp.support_test_state)),
  'clinic history records request, approval, and scoped read events'
);
SELECT extensions.throws_ok(
  $$UPDATE public.support_access_audit_events
    SET details = '{}'::JSONB
    WHERE request_id = (SELECT request_one FROM pg_temp.support_test_state)$$,
  '42501', NULL,
  'application roles cannot alter support audit history'
);

RESET ROLE;
UPDATE public.support_access_grants
SET starts_at = pg_catalog.clock_timestamp() - INTERVAL '2 seconds',
    expires_at = pg_catalog.clock_timestamp() - INTERVAL '1 second'
WHERE id = (SELECT grant_one FROM pg_temp.support_test_state);
SELECT pg_catalog.set_config('request.jwt.claim.sub', '91000000-0000-4000-8000-000000000001', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"91000000-0000-4000-8000-000000000001","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;
SELECT extensions.throws_ok(
  $$SELECT public.read_support_patient_case(
      (SELECT grant_one FROM pg_temp.support_test_state),
      '51000000-0000-4000-8000-000000000001'
    )$$,
  '42501', NULL,
  'an expired grant is rejected'
);

SELECT extensions.lives_ok(
  $$UPDATE pg_temp.support_test_state
    SET request_two = public.create_support_access_request(
      '31000000-0000-4000-8000-000000000001', '51000000-0000-4000-8000-000000000001', NULL, 'Validate a separate support issue',
      ARRAY['appointments'], pg_catalog.clock_timestamp(),
      pg_catalog.clock_timestamp() + INTERVAL '30 minutes', ARRAY['read']
    ) WHERE request_two IS NULL$$,
  'a new explicit request can be created after an earlier grant expires'
);
RESET ROLE;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '91000000-0000-4000-8000-000000000002', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"91000000-0000-4000-8000-000000000002","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;
SELECT extensions.lives_ok(
  $$UPDATE pg_temp.support_test_state AS state_row
    SET grant_two = (public.decide_support_access_request(state_row.request_two, TRUE)->>'grant_id')::UUID$$,
  'a second request has its own clinic approval'
);
SELECT extensions.lives_ok(
  $$SELECT public.revoke_support_access_grant(
      (SELECT grant_two FROM pg_temp.support_test_state), NULL
    )$$,
  'the clinic owner can revoke a grant immediately'
);
RESET ROLE;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '91000000-0000-4000-8000-000000000001', TRUE);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"91000000-0000-4000-8000-000000000001","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;
SELECT extensions.throws_ok(
  $$SELECT public.read_support_patient_case(
      (SELECT grant_two FROM pg_temp.support_test_state),
      '51000000-0000-4000-8000-000000000001'
    )$$,
  '42501', NULL,
  'a revoked grant is rejected immediately'
);
RESET ROLE;
SELECT extensions.throws_ok(
  $$INSERT INTO public.clinic_users (clinic_id, user_id, role, status)
    VALUES ('31000000-0000-4000-8000-000000000001',
      '11000000-0000-4000-8000-000000000001', 'support', 'active')$$,
  '23514', NULL,
  'platform roles cannot be reintroduced as clinic memberships'
);

SELECT * FROM extensions.finish();
ROLLBACK;
