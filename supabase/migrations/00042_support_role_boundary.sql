-- Keep temporary patient-data support access in the support identity domain.
-- Super Admin retains platform administration but cannot create or redeem
-- clinic-approved patient support grants.
BEGIN;

CREATE OR REPLACE FUNCTION private.is_active_support_staff(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
SET row_security = off
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.platform_staff AS staff
    WHERE staff.user_id = p_user_id
      AND staff.role = 'support'::public.user_role
      AND staff.status = 'active'
  );
$function$;
ALTER FUNCTION private.is_active_support_staff(UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.is_active_support_staff(UUID) FROM PUBLIC, anon, authenticated, service_role;

-- Retain the reviewed grant-validation implementation as a private helper.
-- The public RPC wrappers below add a database-enforced support-role check.
ALTER FUNCTION public.create_support_access_request(UUID, UUID, UUID, TEXT, TEXT[], TIMESTAMPTZ, TIMESTAMPTZ, TEXT[])
  SET SCHEMA private;
ALTER FUNCTION private.create_support_access_request(UUID, UUID, UUID, TEXT, TEXT[], TIMESTAMPTZ, TIMESTAMPTZ, TEXT[])
  RENAME TO create_support_access_request_unchecked;
REVOKE ALL ON FUNCTION private.create_support_access_request_unchecked(UUID, UUID, UUID, TEXT, TEXT[], TIMESTAMPTZ, TIMESTAMPTZ, TEXT[])
  FROM PUBLIC, anon, authenticated, service_role;

ALTER FUNCTION public.read_support_patient_case(UUID, UUID) SET SCHEMA private;
ALTER FUNCTION private.read_support_patient_case(UUID, UUID)
  RENAME TO read_support_patient_case_unchecked;
REVOKE ALL ON FUNCTION private.read_support_patient_case_unchecked(UUID, UUID)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.create_support_access_request(
  p_clinic_id UUID,
  p_patient_id UUID,
  p_support_ticket_id UUID,
  p_reason TEXT,
  p_categories TEXT[],
  p_starts_at TIMESTAMPTZ,
  p_expires_at TIMESTAMPTZ,
  p_actions TEXT[] DEFAULT ARRAY['read']::TEXT[]
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth, pg_temp
SET row_security = off
AS $function$
BEGIN
  IF NOT private.is_active_support_staff(private.get_current_user_id()) THEN
    RAISE EXCEPTION 'Active support identity required' USING ERRCODE = '42501';
  END IF;
  RETURN private.create_support_access_request_unchecked(
    p_clinic_id, p_patient_id, p_support_ticket_id, p_reason,
    p_categories, p_starts_at, p_expires_at, p_actions
  );
END;
$function$;
ALTER FUNCTION public.create_support_access_request(UUID, UUID, UUID, TEXT, TEXT[], TIMESTAMPTZ, TIMESTAMPTZ, TEXT[])
  OWNER TO postgres;
REVOKE ALL ON FUNCTION public.create_support_access_request(UUID, UUID, UUID, TEXT, TEXT[], TIMESTAMPTZ, TIMESTAMPTZ, TEXT[])
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_support_access_request(UUID, UUID, UUID, TEXT, TEXT[], TIMESTAMPTZ, TIMESTAMPTZ, TEXT[])
  TO authenticated;

CREATE FUNCTION public.read_support_patient_case(p_grant_id UUID, p_patient_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth, pg_temp
SET row_security = off
AS $function$
BEGIN
  IF NOT private.is_active_support_staff(private.get_current_user_id()) THEN
    RAISE EXCEPTION 'Active support identity required' USING ERRCODE = '42501';
  END IF;
  RETURN private.read_support_patient_case_unchecked(p_grant_id, p_patient_id);
END;
$function$;
ALTER FUNCTION public.read_support_patient_case(UUID, UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.read_support_patient_case(UUID, UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.read_support_patient_case(UUID, UUID) TO authenticated;

COMMENT ON FUNCTION public.create_support_access_request(UUID, UUID, UUID, TEXT, TEXT[], TIMESTAMPTZ, TIMESTAMPTZ, TEXT[])
  IS 'Create a clinic approval request only for an active support identity; Super Admin has no patient-data support role.';
COMMENT ON FUNCTION public.read_support_patient_case(UUID, UUID)
  IS 'Read a narrowly scoped support case only for an active support identity with a live clinic-approved grant.';

COMMIT;
