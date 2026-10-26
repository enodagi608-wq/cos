-- The historical atomic-booking migration revoked PUBLIC but left older
-- explicit anon/authenticated grants intact. Keep the service boundary exact.
BEGIN;

REVOKE ALL ON FUNCTION public.create_public_booking_atomic(
  UUID, UUID, UUID, UUID, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT, TEXT, TEXT
) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.create_public_booking_atomic(
  UUID, UUID, UUID, UUID, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT, TEXT, TEXT
) TO service_role;

COMMIT;
