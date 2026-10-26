-- COS Database: repair the super-admin audit trigger after helper relocation.
-- The trigger must use the private identity helper and internal users.id.

CREATE OR REPLACE FUNCTION public.log_super_admin_access()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth, pg_temp
AS $function$
BEGIN
  IF private.user_has_role(
    public.get_current_clinic_id(),
    'super_admin'::public.user_role
  ) THEN
    INSERT INTO public.data_access_logs (
      clinic_id,
      user_id,
      action,
      entity_type,
      entity_id,
      classification
    )
    VALUES (
      public.get_current_clinic_id(),
      private.get_current_user_id(),
      TG_OP,
      TG_TABLE_NAME,
      CASE TG_OP
        WHEN 'DELETE' THEN OLD.id
        ELSE NEW.id
      END,
      'sensitive'
    );
  END IF;

  RETURN NULL;
END;
$function$;

ALTER FUNCTION public.log_super_admin_access()
  OWNER TO postgres;
ALTER FUNCTION public.log_super_admin_access()
  SET search_path = pg_catalog, public, private, auth, pg_temp;
REVOKE ALL ON FUNCTION public.log_super_admin_access()
  FROM PUBLIC, anon, authenticated, service_role;
