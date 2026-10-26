CREATE OR REPLACE FUNCTION public.manage_impersonation(
  p_action TEXT,
  p_target_user_id UUID DEFAULT NULL,
  p_session_id UUID DEFAULT NULL,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth, pg_temp
SET row_security = off
AS $function$
DECLARE
  v_admin_user_id UUID;
  v_access_log_id UUID;
  v_target_email TEXT;
  v_clinic_id UUID;
  v_session public.impersonation_sessions%ROWTYPE;
BEGIN
  IF NOT private.is_platform_staff() THEN
    RAISE EXCEPTION 'Platform staff authorization required' USING ERRCODE = '42501';
  END IF;

  v_admin_user_id := private.get_current_user_id();
  IF v_admin_user_id IS NULL THEN
    RAISE EXCEPTION 'Internal platform user not found' USING ERRCODE = '42501';
  END IF;

  IF p_action = 'start' THEN
    IF p_target_user_id IS NULL THEN
      RAISE EXCEPTION 'Target user is required' USING ERRCODE = '22023';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.impersonation_sessions
      WHERE admin_user_id = v_admin_user_id AND ended_at IS NULL
    ) THEN
      RAISE EXCEPTION 'An impersonation session is already active' USING ERRCODE = '23505';
    END IF;

    SELECT u.email, cu.clinic_id
    INTO v_target_email, v_clinic_id
    FROM public.users u
    JOIN public.clinic_users cu ON cu.user_id = u.id
    WHERE u.id = p_target_user_id
      AND u.status = 'active'
      AND cu.status = 'active'
      AND cu.role NOT IN ('super_admin'::public.user_role, 'support'::public.user_role)
    ORDER BY cu.is_owner DESC, cu.created_at, cu.clinic_id
    LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Active clinic user not found' USING ERRCODE = 'P0002';
    END IF;

    INSERT INTO public.impersonation_sessions (
      admin_user_id, target_user_id, clinic_id, reason
    )
    VALUES (
      v_admin_user_id, p_target_user_id, v_clinic_id, COALESCE(p_reason, 'Support investigation')
    )
    RETURNING * INTO v_session;

    INSERT INTO public.data_access_logs (
      clinic_id, user_id, action, entity_type, entity_id, classification, reason
    )
    VALUES (
      v_clinic_id, v_admin_user_id, 'IMPERSONATE_START',
      'impersonation_sessions', v_session.id, 'sensitive',
      format('Platform staff acting as %s', COALESCE(v_target_email, p_target_user_id::TEXT))
    )
    RETURNING id INTO v_access_log_id;

    UPDATE public.impersonation_sessions
    SET access_log_id = v_access_log_id
    WHERE id = v_session.id
    RETURNING * INTO v_session;

    INSERT INTO public.platform_events (
      event_type, severity, message, actor_id, clinic_id
    )
    VALUES (
      'impersonation_started', 'warning',
      format('Impersonation session started for %s', COALESCE(v_target_email, p_target_user_id::TEXT)),
      v_admin_user_id, v_clinic_id
    );

    RETURN to_jsonb(v_session);
  ELSIF p_action = 'end' THEN
    SELECT * INTO v_session
    FROM public.impersonation_sessions
    WHERE admin_user_id = v_admin_user_id AND ended_at IS NULL
    ORDER BY started_at DESC
    LIMIT 1
    FOR UPDATE;

    IF NOT FOUND THEN
      RETURN NULL;
    END IF;

    UPDATE public.impersonation_sessions
    SET ended_at = now()
    WHERE id = v_session.id
    RETURNING * INTO v_session;

    INSERT INTO public.data_access_logs (
      clinic_id, user_id, action, entity_type, entity_id, classification, reason
    )
    VALUES (
      v_session.clinic_id, v_admin_user_id, 'IMPERSONATE_END',
      'impersonation_sessions', v_session.id, 'sensitive', 'Ended impersonation session'
    );

    INSERT INTO public.platform_events (
      event_type, severity, message, actor_id, clinic_id
    )
    VALUES (
      'impersonation_ended', 'info', 'Impersonation session ended',
      v_admin_user_id, v_session.clinic_id
    );

    RETURN to_jsonb(v_session);
  END IF;

  RAISE EXCEPTION 'Unsupported impersonation action' USING ERRCODE = '22023';
END;
$function$;

ALTER FUNCTION public.manage_impersonation(TEXT, UUID, UUID, TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.manage_impersonation(TEXT, UUID, UUID, TEXT)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.manage_impersonation(TEXT, UUID, UUID, TEXT)
  TO authenticated;