REVOKE ALL ON TABLE public.audit_logs
  FROM PUBLIC, anon, authenticated;
GRANT INSERT ON TABLE public.audit_logs TO authenticated;

CREATE OR REPLACE FUNCTION private.can_insert_audit_log(
  p_user_id UUID,
  p_clinic_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = off
AS $function$
  SELECT p_user_id = private.get_current_user_id()
    AND EXISTS (
      SELECT 1
      FROM public.clinic_users cu
      WHERE cu.user_id = p_user_id
        AND cu.clinic_id = p_clinic_id
        AND cu.status = 'active'
    );
$function$;
ALTER FUNCTION private.can_insert_audit_log(UUID, UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.can_insert_audit_log(UUID, UUID)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.can_insert_audit_log(UUID, UUID)
  TO authenticated;

DROP POLICY IF EXISTS audit_logs_insert ON public.audit_logs;
CREATE POLICY audit_logs_insert
  ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    private.can_insert_audit_log(user_id, clinic_id)
  );

REVOKE ALL ON TABLE public.data_access_logs
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.data_access_logs TO authenticated;

DROP POLICY IF EXISTS data_access_logs_insert ON public.data_access_logs;
DROP POLICY IF EXISTS data_access_logs_select ON public.data_access_logs;
CREATE POLICY data_access_logs_select
  ON public.data_access_logs
  FOR SELECT TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_any_role(
      clinic_id,
      ARRAY['owner'::public.user_role, 'manager'::public.user_role, 'super_admin'::public.user_role]
    )
  );