-- Run only against a disposable local Supabase database.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(5);

INSERT INTO public.users (id, email, display_name)
VALUES
  ('11000000-0000-4000-8000-000000000001', 'impersonation-admin@example.test', 'Impersonation Admin'),
  ('11000000-0000-4000-8000-000000000002', 'impersonation-target-a@example.test', 'Impersonation Target A'),
  ('11000000-0000-4000-8000-000000000003', 'impersonation-target-b@example.test', 'Impersonation Target B');

SELECT extensions.ok(
  EXISTS (
    SELECT 1 FROM pg_catalog.pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'impersonation_sessions_one_active_per_admin_idx'
      AND indexdef LIKE '%WHERE (ended_at IS NULL)%'
  ),
  'partial unique index enforces one active session per admin'
);

SELECT extensions.lives_ok(
  $$INSERT INTO public.impersonation_sessions (admin_user_id, target_user_id, reason)
    VALUES (
      '11000000-0000-4000-8000-000000000001',
      '11000000-0000-4000-8000-000000000002',
      'uniqueness regression test'
    )$$,
  'first active impersonation session is accepted'
);

SELECT extensions.throws_ok(
  $$INSERT INTO public.impersonation_sessions (admin_user_id, target_user_id, reason)
    VALUES (
      '11000000-0000-4000-8000-000000000001',
      '11000000-0000-4000-8000-000000000003',
      'duplicate active session regression test'
    )$$,
  '23505', NULL,
  'second active session for the same admin is rejected'
);

UPDATE public.impersonation_sessions
SET ended_at = pg_catalog.clock_timestamp()
WHERE admin_user_id = '11000000-0000-4000-8000-000000000001'
  AND ended_at IS NULL;

SELECT extensions.lives_ok(
  $$INSERT INTO public.impersonation_sessions (admin_user_id, target_user_id, reason)
    VALUES (
      '11000000-0000-4000-8000-000000000001',
      '11000000-0000-4000-8000-000000000003',
      'new session after previous session ended'
    )$$,
  'a new active session is accepted after the prior session ends'
);

SELECT extensions.is(
  (SELECT pg_catalog.count(*)::INTEGER
   FROM public.impersonation_sessions
   WHERE admin_user_id = '11000000-0000-4000-8000-000000000001'
     AND expires_at > started_at),
  2,
  'sessions persist an expiry later than their start time'
);

SELECT * FROM extensions.finish();
ROLLBACK;