-- Run only against a disposable local Supabase database:
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(11);

INSERT INTO auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES (
  '21000000-0000-4000-8000-000000000001',
  'authenticated', 'authenticated', 'history-patient@example.test', '',
  pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now()
);

INSERT INTO public.users (id, auth_uid, email, display_name)
VALUES
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'history-owner-a@example.test', 'History Owner A'),
  ('10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', 'history-owner-b@example.test', 'History Owner B');

INSERT INTO public.clinics (id, name, slug)
VALUES
  ('30000000-0000-4000-8000-000000000001', 'History Clinic A', 'history-clinic-a-test'),
  ('30000000-0000-4000-8000-000000000002', 'History Clinic B', 'history-clinic-b-test');

INSERT INTO public.clinic_users (clinic_id, user_id, role, is_owner, status)
VALUES
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'owner', TRUE, 'active'),
  ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'owner', TRUE, 'active');

INSERT INTO public.doctors (id, clinic_id)
VALUES
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001'),
  ('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002');

INSERT INTO public.patients (id, clinic_id, first_name, last_name)
VALUES
  ('50000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'Patient', 'A'),
  ('50000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 'Patient', 'B');

INSERT INTO public.services (id, clinic_id, name, duration_minutes)
VALUES
  ('60000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'Service A', 30),
  ('60000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 'Service B', 30);

SELECT set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000001', TRUE);
SELECT set_config('request.jwt.claim.role', 'service_role', TRUE);
SELECT set_config('request.jwt.claims', '{"sub":"20000000-0000-4000-8000-000000000001","role":"service_role"}', TRUE);
SET LOCAL ROLE service_role;
UPDATE public.patients
SET auth_uid = '21000000-0000-4000-8000-000000000001'
WHERE id = '50000000-0000-4000-8000-000000000001';
RESET ROLE;
SELECT set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT set_config('request.jwt.claims', '{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;

INSERT INTO public.appointments (
  id, appointment_number, clinic_id, doctor_id, patient_id, service_id,
  status, start_time, end_time, timezone
)
VALUES (
  '70000000-0000-4000-8000-000000000001', 'HISTORY-TEST-0001',
  '30000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000001',
  '50000000-0000-4000-8000-000000000001',
  '60000000-0000-4000-8000-000000000001',
  'pending', '2030-01-02 10:00:00+00', '2030-01-02 10:30:00+00', 'UTC'
);

SELECT extensions.throws_ok(
  $$INSERT INTO public.appointment_status_history (
    appointment_id, from_status, to_status, changed_by, created_at
  ) VALUES (
    '70000000-0000-4000-8000-000000000001', 'pending', 'completed',
    '10000000-0000-4000-8000-000000000002', '2000-01-01 00:00:00+00'
  )$$,
  '42501', NULL,
  'authenticated callers cannot forge appointment history'
);

SELECT extensions.lives_ok(
  $$UPDATE public.appointments
    SET status = 'confirmed'
    WHERE id = '70000000-0000-4000-8000-000000000001'$$,
  'authorized staff can make a valid status transition'
);

SELECT extensions.is(
  (SELECT count(*)::INTEGER
   FROM public.appointment_status_history
   WHERE appointment_id = '70000000-0000-4000-8000-000000000001'
     AND from_status = 'pending'
     AND to_status = 'confirmed'
    AND changed_by = '10000000-0000-4000-8000-000000000001'
    AND changed_by_patient_id IS NULL),
  1,
  'status history derives the internal actor from the authenticated UID'
);

SELECT extensions.throws_ok(
  $$UPDATE public.appointments
    SET status = 'completed'
    WHERE id = '70000000-0000-4000-8000-000000000001'$$,
  '23514', NULL,
  'invalid status transitions are rejected by the database'
);

SELECT extensions.lives_ok(
  $$UPDATE public.appointments
    SET start_time = '2030-01-02 11:00:00+00', end_time = '2030-01-02 11:30:00+00'
    WHERE id = '70000000-0000-4000-8000-000000000001'$$,
  'authorized staff can reschedule an appointment'
);

SELECT extensions.is(
  (SELECT count(*)::INTEGER
   FROM public.appointment_reschedule_history
   WHERE appointment_id = '70000000-0000-4000-8000-000000000001'
     AND old_start_time = '2030-01-02 10:00:00+00'
     AND new_start_time = '2030-01-02 11:00:00+00'
     AND changed_by = '10000000-0000-4000-8000-000000000001'
     AND created_at > '2000-01-01 00:00:00+00'),
  1,
  'reschedule history is database-timestamped and actor-bound'
);

SELECT extensions.throws_ok(
  $$UPDATE public.appointments
    SET patient_id = '50000000-0000-4000-8000-000000000002'
    WHERE id = '70000000-0000-4000-8000-000000000001'$$,
  '23514', NULL,
  'cross-clinic patient references are rejected'
);

SELECT set_config('request.jwt.claim.sub', '21000000-0000-4000-8000-000000000001', TRUE);
SELECT set_config('request.jwt.claims', '{"sub":"21000000-0000-4000-8000-000000000001","role":"authenticated"}', TRUE);

SELECT extensions.throws_ok(
  $$UPDATE public.appointments
    SET status = 'no_show'
    WHERE id = '70000000-0000-4000-8000-000000000001'$$,
  '42501', NULL,
  'a patient cannot forge a staff status transition'
);

SELECT extensions.lives_ok(
  $$UPDATE public.appointments
    SET status = 'cancelled', cancellation_reason = 'Patient requested cancellation'
    WHERE id = '70000000-0000-4000-8000-000000000001'$$,
  'a patient may perform the permitted cancellation transition'
);

SELECT set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000001', TRUE);
SELECT set_config('request.jwt.claims', '{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated"}', TRUE);

SELECT extensions.is(
  (SELECT count(*)::INTEGER
   FROM public.appointment_status_history
   WHERE appointment_id = '70000000-0000-4000-8000-000000000001'
     AND from_status = 'confirmed'
     AND to_status = 'cancelled'
     AND changed_by IS NULL
      AND changed_by_patient_id = '50000000-0000-4000-8000-000000000001'),
  1,
    'patient history stores internal patient ID without exposing Auth UID'
);

RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000002', TRUE);
SELECT set_config('request.jwt.claims', '{"sub":"20000000-0000-4000-8000-000000000002","role":"authenticated"}', TRUE);
SET LOCAL ROLE authenticated;

WITH changed AS (
  UPDATE public.appointments
  SET notes = 'cross-clinic mutation attempt'
  WHERE id = '70000000-0000-4000-8000-000000000001'
  RETURNING id
)
SELECT extensions.is(
  (SELECT count(*)::INTEGER FROM changed),
  0,
  'Clinic B cannot update a Clinic A appointment'
);

RESET ROLE;
SELECT * FROM extensions.finish();
ROLLBACK;