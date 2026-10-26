-- COS Database: harden trigger-only SECURITY DEFINER functions.
-- Trigger execution remains available to PostgreSQL; direct API execution does not.

ALTER FUNCTION public.enforce_review_eligibility()
  SET search_path = pg_catalog, public, auth, pg_temp;
ALTER FUNCTION public.log_super_admin_access()
  SET search_path = pg_catalog, public, auth, pg_temp;
ALTER FUNCTION public.handle_new_auth_user()
  SET search_path = pg_catalog, public, auth, pg_temp;

REVOKE ALL ON FUNCTION public.enforce_review_eligibility() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.log_super_admin_access() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated, service_role;
