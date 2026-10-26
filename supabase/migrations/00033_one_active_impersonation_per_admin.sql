-- Enforce the one-active-impersonation-session-per-admin invariant in PostgreSQL.
-- Refuse to hide or delete existing duplicate active sessions during deployment.
ALTER TABLE public.impersonation_sessions
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

UPDATE public.impersonation_sessions
SET expires_at = CASE
  WHEN ended_at IS NULL THEN pg_catalog.clock_timestamp() + INTERVAL '1 hour'
  ELSE started_at + INTERVAL '1 hour'
END
WHERE expires_at IS NULL;

ALTER TABLE public.impersonation_sessions
  ALTER COLUMN expires_at SET NOT NULL;

ALTER TABLE public.impersonation_sessions
  ALTER COLUMN expires_at SET DEFAULT (pg_catalog.now() + INTERVAL '1 hour');

UPDATE public.impersonation_sessions
SET ended_at = expires_at
WHERE ended_at IS NULL
  AND expires_at <= pg_catalog.clock_timestamp();

DO $migration$
DECLARE
  v_admin_user_id UUID;
BEGIN
  SELECT admin_user_id
  INTO v_admin_user_id
  FROM public.impersonation_sessions
  WHERE ended_at IS NULL
  GROUP BY admin_user_id
  HAVING count(*) > 1
  LIMIT 1;

  IF v_admin_user_id IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot enforce active impersonation uniqueness: admin % has multiple active sessions', v_admin_user_id
      USING ERRCODE = '23505';
  END IF;
END;
$migration$;

CREATE UNIQUE INDEX IF NOT EXISTS impersonation_sessions_one_active_per_admin_idx
  ON public.impersonation_sessions (admin_user_id)
  WHERE ended_at IS NULL;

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

  WITH expired_sessions AS (
    UPDATE public.impersonation_sessions
    SET ended_at = expires_at
    WHERE admin_user_id = v_admin_user_id
      AND ended_at IS NULL
      AND expires_at <= pg_catalog.clock_timestamp()
    RETURNING id, clinic_id
  ), access_logs AS (
    INSERT INTO public.data_access_logs (
      clinic_id, user_id, action, entity_type, entity_id, classification, reason
    )
    SELECT clinic_id, v_admin_user_id, 'IMPERSONATE_EXPIRED',
      'impersonation_sessions', id, 'sensitive', 'Impersonation session expired'
    FROM expired_sessions
    RETURNING entity_id
  )
  INSERT INTO public.platform_events (
    event_type, severity, message, actor_id, clinic_id
  )
  SELECT 'impersonation_expired', 'warning', 'Impersonation session expired',
    v_admin_user_id, expired_sessions.clinic_id
  FROM expired_sessions
  JOIN access_logs ON access_logs.entity_id = expired_sessions.id;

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
      admin_user_id, target_user_id, clinic_id, reason, expires_at
    )
    VALUES (
      v_admin_user_id, p_target_user_id, v_clinic_id,
      COALESCE(p_reason, 'Support investigation'),
      pg_catalog.clock_timestamp() + INTERVAL '1 hour'
    )
    RETURNING * INTO v_session;

    INSERT INTO public.data_access_logs (
      clinic_id, user_id, action, entity_type, entity_id, classification, reason
    )
    VALUES (
      v_clinic_id, v_admin_user_id, 'IMPERSONATE_START',
      'impersonation_sessions', v_session.id, 'sensitive',
      pg_catalog.format('Platform staff acting as %s', COALESCE(v_target_email, p_target_user_id::TEXT))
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
      pg_catalog.format('Impersonation session started for %s', COALESCE(v_target_email, p_target_user_id::TEXT)),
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
    SET ended_at = pg_catalog.clock_timestamp()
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