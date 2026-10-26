-- Track clinic-owned deletion requests without deleting customer data.
-- Processing stays blocked pending documented legal/retention review.
BEGIN;

CREATE TABLE public.clinic_deletion_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES public.clinics(id) ON DELETE RESTRICT,
  requested_by_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  reason_code TEXT NOT NULL CHECK (reason_code IN ('clinic_closure', 'provider_change', 'other')),
  status TEXT NOT NULL DEFAULT 'pending_legal_review'
    CHECK (status IN ('pending_legal_review', 'blocked', 'processing', 'retry_wait', 'completed', 'rejected', 'cancelled')),
  requested_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  completed_at TIMESTAMPTZ,
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  progress JSONB NOT NULL DEFAULT '{"stage":"legal_review","completed_categories":[]}'::JSONB,
  retention_summary JSONB NOT NULL DEFAULT '{"verified":false,"retained_categories":[]}'::JSONB,
  CHECK (status <> 'completed' OR completed_at IS NOT NULL),
  CHECK (status = 'completed' OR completed_at IS NULL)
);

COMMENT ON TABLE public.clinic_deletion_requests IS
  'Owner-initiated clinic deletion requests. A request is not proof of deletion; processing requires a verified retention/legal policy and a trusted worker.';

CREATE UNIQUE INDEX clinic_deletion_one_open_request
  ON public.clinic_deletion_requests (clinic_id)
  WHERE status IN ('pending_legal_review', 'blocked', 'processing', 'retry_wait');

CREATE TABLE public.clinic_deletion_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.clinic_deletion_requests(id) ON DELETE RESTRICT,
  clinic_id UUID NOT NULL REFERENCES public.clinics(id) ON DELETE RESTRICT,
  actor_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('requested', 'status_changed', 'progressed', 'retry_scheduled')),
  from_status TEXT,
  to_status TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

ALTER TABLE public.clinic_deletion_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinic_deletion_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE public.clinic_deletion_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinic_deletion_events FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.clinic_deletion_requests, public.clinic_deletion_events FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.clinic_deletion_requests TO authenticated;
GRANT SELECT ON TABLE public.clinic_deletion_events TO authenticated;
GRANT ALL ON TABLE public.clinic_deletion_requests, public.clinic_deletion_events TO service_role;

CREATE POLICY clinic_deletion_request_owner_read ON public.clinic_deletion_requests
  FOR SELECT TO authenticated
  USING (private.user_has_role(clinic_id, 'owner'::public.user_role));

CREATE POLICY clinic_deletion_request_owner_create ON public.clinic_deletion_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    private.user_has_role(clinic_id, 'owner'::public.user_role)
    AND requested_by_user_id = private.get_current_user_id()
    AND status = 'pending_legal_review'
    AND attempt_count = 0
    AND progress = '{"stage":"legal_review","completed_categories":[]}'::JSONB
    AND retention_summary = '{"verified":false,"retained_categories":[]}'::JSONB
  );

CREATE POLICY clinic_deletion_events_owner_read ON public.clinic_deletion_events
  FOR SELECT TO authenticated
  USING (private.user_has_role(clinic_id, 'owner'::public.user_role));

CREATE TABLE public.privacy_operation_rate_limits (
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  operation TEXT NOT NULL CHECK (operation IN ('clinic_export', 'clinic_deletion_request', 'admin_support_request')),
  attempt_count INTEGER NOT NULL CHECK (attempt_count > 0),
  window_started_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (user_id, operation)
);
ALTER TABLE public.privacy_operation_rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.privacy_operation_rate_limits FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.privacy_operation_rate_limits FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.consume_privacy_operation_rate_limit(p_operation TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth, pg_temp
SET row_security = off
AS $function$
DECLARE
  v_user_id UUID := private.get_current_user_id();
  v_limit INTEGER;
  v_count INTEGER;
BEGIN
  IF v_user_id IS NULL OR p_operation IS NULL
     OR p_operation NOT IN ('clinic_export', 'clinic_deletion_request', 'admin_support_request') THEN
    RETURN FALSE;
  END IF;

  v_limit := CASE p_operation
    WHEN 'clinic_export' THEN 2
    WHEN 'clinic_deletion_request' THEN 1
    WHEN 'admin_support_request' THEN 10
  END;

  INSERT INTO public.privacy_operation_rate_limits AS existing (
    user_id, operation, attempt_count, window_started_at
  ) VALUES (v_user_id, p_operation, 1, pg_catalog.now())
  ON CONFLICT (user_id, operation) DO UPDATE
    SET attempt_count = CASE
          WHEN existing.window_started_at <= pg_catalog.now() - INTERVAL '24 hours' THEN 1
          ELSE existing.attempt_count + 1
        END,
        window_started_at = CASE
          WHEN existing.window_started_at <= pg_catalog.now() - INTERVAL '24 hours' THEN pg_catalog.now()
          ELSE existing.window_started_at
        END
  RETURNING attempt_count INTO v_count;

  RETURN v_count <= v_limit;
END;
$function$;
ALTER FUNCTION public.consume_privacy_operation_rate_limit(TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.consume_privacy_operation_rate_limit(TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.consume_privacy_operation_rate_limit(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION private.record_clinic_deletion_event()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth, pg_temp
SET row_security = off
AS $function$
BEGIN
  INSERT INTO public.clinic_deletion_events (
    request_id, clinic_id, actor_user_id, event_type, from_status, to_status, details
  ) VALUES (
    NEW.id,
    NEW.clinic_id,
    CASE WHEN TG_OP = 'INSERT' THEN NEW.requested_by_user_id ELSE private.get_current_user_id() END,
    CASE WHEN TG_OP = 'INSERT' THEN 'requested' ELSE 'status_changed' END,
    CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.status END,
    NEW.status,
    jsonb_build_object('stage', NEW.progress->>'stage')
  );
  RETURN NEW;
END;
$function$;
ALTER FUNCTION private.record_clinic_deletion_event() OWNER TO postgres;
REVOKE ALL ON FUNCTION private.record_clinic_deletion_event() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER clinic_deletion_request_event_insert
  AFTER INSERT ON public.clinic_deletion_requests
  FOR EACH ROW EXECUTE FUNCTION private.record_clinic_deletion_event();
CREATE TRIGGER clinic_deletion_request_event_update
  AFTER UPDATE OF status, progress, retention_summary ON public.clinic_deletion_requests
  FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status OR OLD.progress IS DISTINCT FROM NEW.progress OR OLD.retention_summary IS DISTINCT FROM NEW.retention_summary)
  EXECUTE FUNCTION private.record_clinic_deletion_event();

CREATE OR REPLACE FUNCTION private.reject_clinic_deletion_event_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $function$
BEGIN
  RAISE EXCEPTION 'Clinic deletion events are immutable' USING ERRCODE = '55000';
END;
$function$;
ALTER FUNCTION private.reject_clinic_deletion_event_mutation() OWNER TO postgres;
REVOKE ALL ON FUNCTION private.reject_clinic_deletion_event_mutation() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER clinic_deletion_events_immutable
  BEFORE UPDATE OR DELETE ON public.clinic_deletion_events
  FOR EACH ROW EXECUTE FUNCTION private.reject_clinic_deletion_event_mutation();

COMMIT;
