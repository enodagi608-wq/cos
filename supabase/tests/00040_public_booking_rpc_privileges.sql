BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(5);

SELECT extensions.ok(
  pg_catalog.to_regprocedure('public.create_public_booking_atomic(uuid,uuid,uuid,uuid,timestamp with time zone,timestamp with time zone,text,text,text,text)') IS NOT NULL,
  'atomic public booking function exists'
);

SELECT extensions.ok(
  NOT pg_catalog.has_function_privilege('anon', 'public.create_public_booking_atomic(uuid,uuid,uuid,uuid,timestamp with time zone,timestamp with time zone,text,text,text,text)', 'EXECUTE'),
  'anonymous callers cannot invoke the service-only booking function'
);

SELECT extensions.ok(
  NOT pg_catalog.has_function_privilege('authenticated', 'public.create_public_booking_atomic(uuid,uuid,uuid,uuid,timestamp with time zone,timestamp with time zone,text,text,text,text)', 'EXECUTE'),
  'authenticated clinic callers cannot bypass the booking API'
);

SELECT extensions.ok(
  pg_catalog.has_function_privilege('service_role', 'public.create_public_booking_atomic(uuid,uuid,uuid,uuid,timestamp with time zone,timestamp with time zone,text,text,text,text)', 'EXECUTE'),
  'the server service role retains the booking RPC required by the authorized API'
);

SET LOCAL ROLE anon;
SELECT extensions.throws_ok(
  $$SELECT * FROM public.create_public_booking_atomic(
    NULL::UUID, NULL::UUID, NULL::UUID, NULL::UUID,
    NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ,
    NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT
  )$$,
  '42501',
  NULL,
  'anon execution is rejected by PostgreSQL'
);
RESET ROLE;

SELECT * FROM extensions.finish();
ROLLBACK;
