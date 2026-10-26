-- COS privacy boundary: separate platform staff from clinic membership and
-- add clinic-approved, short-lived, read-only support access.
-- Additive migration. Run against a disposable Supabase database first.

BEGIN;

CREATE TABLE IF NOT EXISTS public.platform_staff (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE RESTRICT,
  role public.user_role NOT NULL CHECK (role IN ('super_admin'::public.user_role, 'support'::public.user_role)),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'revoked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

COMMENT ON TABLE public.platform_staff IS
  'Platform-only roles. Membership here does not grant clinic data access.';

-- Preserve existing platform role assignments in a separate permission domain.
INSERT INTO public.platform_staff (user_id, role, status)
SELECT
  cu.user_id,
  CASE
    WHEN pg_catalog.bool_or(cu.role = 'super_admin'::public.user_role AND cu.status = 'active')
      THEN 'super_admin'::public.user_role
    WHEN pg_catalog.bool_or(cu.role = 'support'::public.user_role AND cu.status = 'active')
      THEN 'support'::public.user_role
    WHEN pg_catalog.bool_or(cu.role = 'super_admin'::public.user_role)
      THEN 'super_admin'::public.user_role
    ELSE 'support'::public.user_role
  END,
  CASE WHEN pg_catalog.bool_or(cu.status = 'active') THEN 'active' ELSE 'suspended' END
FROM public.clinic_users AS cu
WHERE cu.role IN ('super_admin'::public.user_role, 'support'::public.user_role)
GROUP BY cu.user_id
ON CONFLICT (user_id) DO UPDATE
SET role = EXCLUDED.role,
    status = EXCLUDED.status,
    updated_at = pg_catalog.now();

DELETE FROM public.clinic_users
WHERE role IN ('super_admin'::public.user_role, 'support'::public.user_role);

ALTER TABLE public.platform_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_staff FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.platform_staff FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.platform_staff TO authenticated;

CREATE POLICY platform_staff_read_self ON public.platform_staff
  FOR SELECT TO authenticated
  USING (user_id = private.get_current_user_id());

-- Replace the old clinic_users-based platform predicate and prevent those
-- platform-only role values from satisfying any clinic role predicate.
CREATE OR REPLACE FUNCTION private.is_platform_staff()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = off
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.platform_staff AS ps
    WHERE ps.user_id = private.get_current_user_id()
      AND ps.status = 'active'
  );
$function$;
ALTER FUNCTION private.is_platform_staff() OWNER TO postgres;

CREATE OR REPLACE FUNCTION private.user_has_role(p_clinic_id UUID, p_role public.user_role)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = off
AS $function$
  SELECT p_role NOT IN ('super_admin'::public.user_role, 'support'::public.user_role)
    AND EXISTS (
      SELECT 1
      FROM public.clinic_users AS cu
      WHERE cu.clinic_id = p_clinic_id
        AND cu.user_id = private.get_current_user_id()
        AND cu.role = p_role
        AND cu.status = 'active'
    );
$function$;
ALTER FUNCTION private.user_has_role(UUID, public.user_role) OWNER TO postgres;

CREATE OR REPLACE FUNCTION private.user_has_any_role(p_clinic_id UUID, p_roles public.user_role[])
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = off
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.clinic_users AS cu
    WHERE cu.clinic_id = p_clinic_id
      AND cu.user_id = private.get_current_user_id()
      AND cu.role = ANY(p_roles)
      AND cu.role NOT IN ('super_admin'::public.user_role, 'support'::public.user_role)
      AND cu.status = 'active'
  );
$function$;
ALTER FUNCTION private.user_has_any_role(UUID, public.user_role[]) OWNER TO postgres;

REVOKE ALL ON FUNCTION private.is_platform_staff() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.user_has_role(UUID, public.user_role) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.user_has_any_role(UUID, public.user_role[]) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_platform_staff() TO authenticated;
GRANT EXECUTE ON FUNCTION private.user_has_role(UUID, public.user_role) TO authenticated;
GRANT EXECUTE ON FUNCTION private.user_has_any_role(UUID, public.user_role[]) TO authenticated;
-- Needed by the self-row RLS policies below; the private schema is not exposed
-- through the Supabase Data API, and the function returns only the caller ID.
GRANT EXECUTE ON FUNCTION private.get_current_user_id() TO authenticated;

-- Platform staff may administer clinic registration metadata without
-- receiving access to patient/clinical tables.
DROP POLICY IF EXISTS clinics_platform_staff_select ON public.clinics;
CREATE POLICY clinics_platform_staff_select ON public.clinics
  FOR SELECT TO authenticated
  USING (private.is_platform_staff());

-- Platform staff can see ticket queue metadata, but not clinic-submitted
-- subjects, descriptions, message bodies, or attachments through table RLS.
DROP POLICY IF EXISTS support_tickets_select ON public.support_tickets;
CREATE POLICY support_tickets_select ON public.support_tickets
  FOR SELECT TO authenticated
  USING (clinic_id = public.get_current_clinic_id());

DROP POLICY IF EXISTS support_ticket_messages_select ON public.support_ticket_messages;
CREATE POLICY support_ticket_messages_select ON public.support_ticket_messages
  FOR SELECT TO authenticated
  USING (
    ticket_id IN (
      SELECT ticket.id FROM public.support_tickets AS ticket
      WHERE ticket.clinic_id = public.get_current_clinic_id()
    )
    OR (
      sender_type = 'support'::public.ticket_sender_type
      AND sender_id = private.get_current_user_id()
      AND private.is_platform_staff()
    )
  );

CREATE OR REPLACE FUNCTION public.list_platform_support_ticket_metadata(
  p_status TEXT DEFAULT NULL,
  p_offset INTEGER DEFAULT 0,
  p_limit INTEGER DEFAULT 20
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth, pg_temp
SET row_security = off
AS $function$
DECLARE
  v_total BIGINT;
  v_data JSONB;
BEGIN
  IF NOT private.is_platform_staff() THEN
    RAISE EXCEPTION 'Platform staff authorization required' USING ERRCODE = '42501';
  END IF;
  IF p_status IS NOT NULL AND p_status NOT IN ('open', 'pending', 'resolved', 'closed') THEN
    RAISE EXCEPTION 'Unsupported support ticket status' USING ERRCODE = '22023';
  END IF;
  IF p_offset IS NULL OR p_limit IS NULL OR p_offset < 0 OR p_limit NOT BETWEEN 1 AND 50 THEN
    RAISE EXCEPTION 'Invalid support ticket page' USING ERRCODE = '22023';
  END IF;

  SELECT pg_catalog.count(*) INTO v_total
  FROM public.support_tickets AS ticket
  WHERE p_status IS NULL OR ticket.status::TEXT = p_status;

  SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id', page.id,
    'clinic_id', page.clinic_id,
    'clinic_name', page.clinic_name,
    'priority', page.priority,
    'status', page.status,
    'created_at', page.created_at,
    'updated_at', page.updated_at
  ) ORDER BY page.updated_at DESC), '[]'::JSONB)
  INTO v_data
  FROM (
    SELECT ticket.id, ticket.clinic_id, clinic.name AS clinic_name,
           ticket.priority::TEXT AS priority, ticket.status::TEXT AS status,
           ticket.created_at, ticket.updated_at
    FROM public.support_tickets AS ticket
    LEFT JOIN public.clinics AS clinic ON clinic.id = ticket.clinic_id
    WHERE p_status IS NULL OR ticket.status::TEXT = p_status
    ORDER BY ticket.updated_at DESC
    OFFSET p_offset LIMIT p_limit
  ) AS page;

  RETURN pg_catalog.jsonb_build_object('data', v_data, 'total', v_total, 'page', p_offset, 'page_size', p_limit);
END;
$function$;
ALTER FUNCTION public.list_platform_support_ticket_metadata(TEXT, INTEGER, INTEGER) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.list_platform_support_ticket_metadata(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_platform_support_ticket_metadata(TEXT, INTEGER, INTEGER) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_platform_support_ticket_context(p_ticket_id UUID)
RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth, pg_temp
SET row_security = off
AS $function$
  SELECT CASE WHEN private.is_platform_staff() THEN (
    SELECT pg_catalog.jsonb_build_object(
      'id', ticket.id, 'clinic_id', ticket.clinic_id, 'status', ticket.status::TEXT
    )
    FROM public.support_tickets AS ticket
    WHERE ticket.id = p_ticket_id
  ) ELSE NULL END;
$function$;
ALTER FUNCTION public.get_platform_support_ticket_context(UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_platform_support_ticket_context(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_platform_support_ticket_context(UUID) TO authenticated;

-- Operational/admin screens receive identifiers and event types only. Raw
-- event messages/payloads and legacy impersonation reason text stay unreadable.
DROP POLICY IF EXISTS platform_events_select ON public.platform_events;
REVOKE SELECT ON TABLE public.platform_events FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.list_platform_event_metadata(p_limit INTEGER DEFAULT 10)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth, pg_temp
SET row_security = off
AS $function$
DECLARE
  v_data JSONB;
BEGIN
  IF NOT private.is_platform_staff() OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Platform staff authorization required' USING ERRCODE = '42501';
  END IF;
  SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id', event.id, 'event_type', event.event_type, 'severity', event.severity,
    'clinic_id', event.clinic_id, 'created_at', event.created_at
  ) ORDER BY event.created_at DESC), '[]'::JSONB)
  INTO v_data
  FROM (
    SELECT id, event_type, severity, clinic_id, created_at
    FROM public.platform_events
    ORDER BY created_at DESC
    LIMIT p_limit
  ) AS event;
  RETURN v_data;
END;
$function$;
ALTER FUNCTION public.list_platform_event_metadata(INTEGER) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.list_platform_event_metadata(INTEGER) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_platform_event_metadata(INTEGER) TO authenticated;

REVOKE ALL ON TABLE public.impersonation_sessions FROM PUBLIC, anon, authenticated, service_role;
DROP POLICY IF EXISTS impersonation_sessions_all ON public.impersonation_sessions;
CREATE OR REPLACE FUNCTION public.list_platform_legacy_impersonation_metadata()
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth, pg_temp
SET row_security = off
AS $function$
DECLARE
  v_data JSONB;
BEGIN
  IF NOT private.is_platform_staff() THEN
    RAISE EXCEPTION 'Platform staff authorization required' USING ERRCODE = '42501';
  END IF;
  SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id', session.id, 'admin_user_id', session.admin_user_id,
    'target_user_id', session.target_user_id, 'clinic_id', session.clinic_id,
    'started_at', session.started_at, 'ended_at', session.ended_at
  ) ORDER BY session.started_at DESC), '[]'::JSONB)
  INTO v_data
  FROM (
    SELECT id, admin_user_id, target_user_id, clinic_id, started_at, ended_at
    FROM public.impersonation_sessions
    ORDER BY started_at DESC
    LIMIT 50
  ) AS session;
  RETURN v_data;
END;
$function$;
ALTER FUNCTION public.list_platform_legacy_impersonation_metadata() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.list_platform_legacy_impersonation_metadata() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_platform_legacy_impersonation_metadata() TO authenticated;

CREATE OR REPLACE FUNCTION private.reject_platform_clinic_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $function$
BEGIN
  IF NEW.role IN ('super_admin'::public.user_role, 'support'::public.user_role) THEN
    RAISE EXCEPTION 'Platform staff roles cannot be clinic memberships'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$function$;
ALTER FUNCTION private.reject_platform_clinic_role() OWNER TO postgres;
REVOKE ALL ON FUNCTION private.reject_platform_clinic_role() FROM PUBLIC, anon, authenticated, service_role;
DROP TRIGGER IF EXISTS clinic_users_reject_platform_roles ON public.clinic_users;
CREATE TRIGGER clinic_users_reject_platform_roles
  BEFORE INSERT OR UPDATE OF role ON public.clinic_users
  FOR EACH ROW EXECUTE FUNCTION private.reject_platform_clinic_role();

-- Patient-originated deletion requests are visible to the patient and the
-- responsible clinic owner/manager, not to platform roles by default.
CREATE OR REPLACE FUNCTION private.can_read_patient_deletion_request(p_patient_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = off
AS $function$
  SELECT EXISTS (
      SELECT 1 FROM public.patients AS patient_row
      WHERE patient_row.id = p_patient_id AND patient_row.auth_uid = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.patients AS patient_row
      WHERE patient_row.id = p_patient_id
        AND private.user_has_any_role(
          patient_row.clinic_id,
          ARRAY['owner'::public.user_role, 'manager'::public.user_role]
        )
    );
$function$;
ALTER FUNCTION private.can_read_patient_deletion_request(UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.can_read_patient_deletion_request(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.can_read_patient_deletion_request(UUID) TO authenticated;
DROP POLICY IF EXISTS data_deletion_requests_select ON public.data_deletion_requests;
CREATE POLICY data_deletion_requests_select ON public.data_deletion_requests
  FOR SELECT TO authenticated
  USING (private.can_read_patient_deletion_request(patient_id));

CREATE TABLE public.support_access_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES public.clinics(id) ON DELETE RESTRICT,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE RESTRICT,
  requester_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  support_ticket_id UUID REFERENCES public.support_tickets(id) ON DELETE SET NULL,
  reason TEXT NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(reason)) BETWEEN 1 AND 500),
  requested_categories TEXT[] NOT NULL,
  requested_actions TEXT[] NOT NULL DEFAULT ARRAY['read']::TEXT[],
  read_only BOOLEAN NOT NULL DEFAULT TRUE CHECK (read_only),
  starts_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'expired', 'revoked', 'cancelled')),
  approved_by_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CHECK (expires_at > starts_at),
  CHECK (cardinality(requested_categories) BETWEEN 1 AND 5),
  CHECK (requested_categories <@ ARRAY[
    'patient_demographics', 'clinical_profile', 'appointments',
    'clinical_notes', 'document_metadata'
  ]::TEXT[]),
  CHECK (requested_actions = ARRAY['read']::TEXT[])
);

CREATE TABLE public.support_access_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL UNIQUE REFERENCES public.support_access_requests(id) ON DELETE RESTRICT,
  clinic_id UUID NOT NULL REFERENCES public.clinics(id) ON DELETE RESTRICT,
  support_user_id UUID NOT NULL REFERENCES public.platform_staff(user_id) ON DELETE RESTRICT,
  categories TEXT[] NOT NULL,
  actions TEXT[] NOT NULL DEFAULT ARRAY['read']::TEXT[],
  read_only BOOLEAN NOT NULL DEFAULT TRUE CHECK (read_only),
  starts_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  approved_by_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  approved_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CHECK (expires_at > starts_at),
  CHECK (actions = ARRAY['read']::TEXT[])
);

COMMENT ON TABLE public.support_access_grants IS
  'Database-checked clinic support authorization; grant ID is not a bearer credential.';
COMMENT ON COLUMN public.support_access_grants.categories IS
  'Exact approved scope. File bytes are not available; document_metadata returns metadata only.';

CREATE TABLE public.support_access_audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES public.clinics(id) ON DELETE RESTRICT,
  request_id UUID NOT NULL REFERENCES public.support_access_requests(id) ON DELETE RESTRICT,
  grant_id UUID REFERENCES public.support_access_grants(id) ON DELETE RESTRICT,
  actor_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  support_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'requested', 'approved', 'rejected', 'read', 'revoked', 'access_denied'
  )),
  categories TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  resource_type TEXT,
  resource_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX support_access_requests_clinic_created_idx
  ON public.support_access_requests (clinic_id, created_at DESC);
CREATE INDEX support_access_requests_requester_created_idx
  ON public.support_access_requests (requester_user_id, created_at DESC);
CREATE INDEX support_access_requests_patient_idx
  ON public.support_access_requests (clinic_id, patient_id, created_at DESC);
CREATE INDEX support_access_grants_active_idx
  ON public.support_access_grants (support_user_id, clinic_id, starts_at, expires_at)
  WHERE revoked_at IS NULL;
CREATE INDEX support_access_audit_clinic_created_idx
  ON public.support_access_audit_events (clinic_id, created_at DESC);

ALTER TABLE public.support_access_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_access_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_access_audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_access_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE public.support_access_grants FORCE ROW LEVEL SECURITY;
ALTER TABLE public.support_access_audit_events FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.support_access_requests FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE public.support_access_grants FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE public.support_access_audit_events FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.support_access_requests TO authenticated;
GRANT SELECT ON TABLE public.support_access_grants TO authenticated;
GRANT SELECT ON TABLE public.support_access_audit_events TO authenticated;

CREATE POLICY support_access_requests_clinic_owner_or_requester ON public.support_access_requests
  FOR SELECT TO authenticated
  USING (
    requester_user_id = private.get_current_user_id()
    OR private.user_has_role(clinic_id, 'owner'::public.user_role)
  );

CREATE POLICY support_access_grants_clinic_owner_or_support_user ON public.support_access_grants
  FOR SELECT TO authenticated
  USING (
    private.user_has_role(clinic_id, 'owner'::public.user_role)
    OR support_user_id = private.get_current_user_id()
  );

CREATE POLICY support_access_audit_clinic_owner_or_requester ON public.support_access_audit_events
  FOR SELECT TO authenticated
  USING (
    private.user_has_role(clinic_id, 'owner'::public.user_role)
    OR EXISTS (
      SELECT 1
      FROM public.support_access_requests AS request_row
      WHERE request_row.id = support_access_audit_events.request_id
        AND request_row.requester_user_id = private.get_current_user_id()
    )
  );

CREATE OR REPLACE FUNCTION private.reject_support_audit_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $function$
BEGIN
  RAISE EXCEPTION 'Support access audit history is append-only'
    USING ERRCODE = '42501';
END;
$function$;
ALTER FUNCTION private.reject_support_audit_mutation() OWNER TO postgres;
REVOKE ALL ON FUNCTION private.reject_support_audit_mutation() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER support_access_audit_events_immutable
  BEFORE UPDATE OR DELETE ON public.support_access_audit_events
  FOR EACH ROW EXECUTE FUNCTION private.reject_support_audit_mutation();

CREATE OR REPLACE FUNCTION public.create_support_access_request(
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
DECLARE
  v_support_user_id UUID;
  v_request_id UUID;
BEGIN
  v_support_user_id := private.get_current_user_id();
  IF v_support_user_id IS NULL OR NOT private.is_platform_staff() THEN
    RAISE EXCEPTION 'Platform support authorization required' USING ERRCODE = '42501';
  END IF;
  IF p_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_reason)) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION 'A concise support reason is required' USING ERRCODE = '22023';
  END IF;
  IF p_categories IS NULL OR pg_catalog.cardinality(p_categories) NOT BETWEEN 1 AND 5
     OR EXISTS (
       SELECT 1 FROM pg_catalog.unnest(p_categories) AS category(value)
       WHERE category.value NOT IN (
         'patient_demographics', 'clinical_profile', 'appointments',
         'clinical_notes', 'document_metadata'
       )
     )
     OR pg_catalog.cardinality(p_categories) <>
       (SELECT pg_catalog.count(DISTINCT category.value)::INTEGER
        FROM pg_catalog.unnest(p_categories) AS category(value)) THEN
    RAISE EXCEPTION 'Unsupported or duplicate support category' USING ERRCODE = '22023';
  END IF;
  IF p_actions IS DISTINCT FROM ARRAY['read']::TEXT[] THEN
    RAISE EXCEPTION 'Only read-only support requests are currently available' USING ERRCODE = '22023';
  END IF;
  IF p_starts_at IS NULL OR p_expires_at IS NULL
     OR p_starts_at < pg_catalog.clock_timestamp() - INTERVAL '30 seconds'
     OR p_expires_at <= p_starts_at
     OR p_expires_at > p_starts_at + INTERVAL '1 hour' THEN
    RAISE EXCEPTION 'Support access must start in the future and last at most one hour'
      USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.clinics AS clinic_row WHERE clinic_row.id = p_clinic_id) THEN
    RAISE EXCEPTION 'Target clinic was not found' USING ERRCODE = 'P0002';
  END IF;
  IF p_patient_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.patients AS patient_row
    WHERE patient_row.id = p_patient_id
      AND patient_row.clinic_id = p_clinic_id
      AND patient_row.deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'A patient within the target clinic is required' USING ERRCODE = '22023';
  END IF;
  IF p_support_ticket_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.support_tickets AS ticket
    WHERE ticket.id = p_support_ticket_id AND ticket.clinic_id = p_clinic_id
  ) THEN
    RAISE EXCEPTION 'Support ticket does not belong to the target clinic' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.support_access_requests (
    clinic_id, patient_id, requester_user_id, support_ticket_id, reason,
    requested_categories, requested_actions, starts_at, expires_at
  ) VALUES (
    p_clinic_id, p_patient_id, v_support_user_id, p_support_ticket_id, pg_catalog.btrim(p_reason),
    p_categories, p_actions, p_starts_at, p_expires_at
  ) RETURNING id INTO v_request_id;

  INSERT INTO public.support_access_audit_events (
    clinic_id, request_id, actor_user_id, support_user_id, event_type,
    categories, details
  ) VALUES (
    p_clinic_id, v_request_id, v_support_user_id, v_support_user_id, 'requested',
    p_categories, pg_catalog.jsonb_build_object('actions', p_actions, 'expires_at', p_expires_at)
  );
  RETURN v_request_id;
END;
$function$;
ALTER FUNCTION public.create_support_access_request(UUID, UUID, UUID, TEXT, TEXT[], TIMESTAMPTZ, TIMESTAMPTZ, TEXT[]) OWNER TO postgres;

CREATE OR REPLACE FUNCTION public.decide_support_access_request(
  p_request_id UUID,
  p_approve BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth, pg_temp
SET row_security = off
AS $function$
DECLARE
  v_request public.support_access_requests%ROWTYPE;
  v_actor_user_id UUID;
  v_grant_id UUID;
BEGIN
  v_actor_user_id := private.get_current_user_id();
  SELECT * INTO v_request
  FROM public.support_access_requests
  WHERE id = p_request_id
  FOR UPDATE;
  IF NOT FOUND OR NOT private.user_has_role(v_request.clinic_id, 'owner'::public.user_role) THEN
    RAISE EXCEPTION 'Clinic owner authorization required' USING ERRCODE = '42501';
  END IF;
  IF v_request.status <> 'pending' THEN
    RAISE EXCEPTION 'Support request is no longer pending' USING ERRCODE = '23514';
  END IF;
  IF v_request.expires_at <= pg_catalog.clock_timestamp() THEN
    UPDATE public.support_access_requests
    SET status = 'expired', decided_at = pg_catalog.clock_timestamp(), updated_at = pg_catalog.clock_timestamp()
    WHERE id = v_request.id;
    INSERT INTO public.support_access_audit_events (
      clinic_id, request_id, actor_user_id, support_user_id, event_type,
      categories, details
    ) VALUES (
      v_request.clinic_id, v_request.id, v_actor_user_id, v_request.requester_user_id,
      'access_denied', v_request.requested_categories,
      pg_catalog.jsonb_build_object('reason', 'request_expired')
    );
    RETURN pg_catalog.jsonb_build_object('request_id', v_request.id, 'status', 'expired');
  END IF;

  IF p_approve THEN
    INSERT INTO public.support_access_grants (
      request_id, clinic_id, support_user_id, categories, actions,
      starts_at, expires_at, approved_by_user_id, approved_at
    ) VALUES (
      v_request.id, v_request.clinic_id, v_request.requester_user_id,
      v_request.requested_categories, v_request.requested_actions,
      CASE
        WHEN v_request.starts_at > pg_catalog.clock_timestamp() THEN v_request.starts_at
        ELSE pg_catalog.clock_timestamp()
      END,
      v_request.expires_at, v_actor_user_id, pg_catalog.clock_timestamp()
    ) RETURNING id INTO v_grant_id;

    UPDATE public.support_access_requests
    SET status = 'approved', approved_by_user_id = v_actor_user_id,
        approved_at = pg_catalog.clock_timestamp(), decided_at = pg_catalog.clock_timestamp(),
        updated_at = pg_catalog.clock_timestamp()
    WHERE id = v_request.id;

    INSERT INTO public.support_access_audit_events (
      clinic_id, request_id, grant_id, actor_user_id, support_user_id,
      event_type, categories, details
    ) VALUES (
      v_request.clinic_id, v_request.id, v_grant_id, v_actor_user_id,
      v_request.requester_user_id, 'approved', v_request.requested_categories,
      pg_catalog.jsonb_build_object('expires_at', v_request.expires_at, 'read_only', TRUE)
    );
    RETURN pg_catalog.jsonb_build_object(
      'request_id', v_request.id, 'grant_id', v_grant_id,
      'status', 'approved', 'expires_at', v_request.expires_at,
      'categories', v_request.requested_categories, 'actions', v_request.requested_actions
    );
  END IF;

  UPDATE public.support_access_requests
  SET status = 'rejected', decided_at = pg_catalog.clock_timestamp(), updated_at = pg_catalog.clock_timestamp()
  WHERE id = v_request.id;
  INSERT INTO public.support_access_audit_events (
    clinic_id, request_id, actor_user_id, support_user_id, event_type,
    categories, details
  ) VALUES (
    v_request.clinic_id, v_request.id, v_actor_user_id, v_request.requester_user_id,
    'rejected', v_request.requested_categories, '{}'::JSONB
  );
  RETURN pg_catalog.jsonb_build_object('request_id', v_request.id, 'status', 'rejected');
END;
$function$;
ALTER FUNCTION public.decide_support_access_request(UUID, BOOLEAN) OWNER TO postgres;

CREATE OR REPLACE FUNCTION public.revoke_support_access_grant(
  p_grant_id UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth, pg_temp
SET row_security = off
AS $function$
DECLARE
  v_grant public.support_access_grants%ROWTYPE;
  v_actor_user_id UUID;
BEGIN
  v_actor_user_id := private.get_current_user_id();
  SELECT * INTO v_grant
  FROM public.support_access_grants
  WHERE id = p_grant_id
  FOR UPDATE;
  IF NOT FOUND OR NOT (
    private.user_has_role(v_grant.clinic_id, 'owner'::public.user_role)
    OR (private.is_platform_staff() AND v_grant.support_user_id = v_actor_user_id)
  ) THEN
    RAISE EXCEPTION 'Grant revocation authorization required' USING ERRCODE = '42501';
  END IF;
  IF v_grant.revoked_at IS NOT NULL THEN
    RETURN TRUE;
  END IF;

  UPDATE public.support_access_grants
  SET revoked_at = pg_catalog.clock_timestamp()
  WHERE id = v_grant.id;
  UPDATE public.support_access_requests
  SET status = 'revoked', updated_at = pg_catalog.clock_timestamp()
  WHERE id = v_grant.request_id AND status = 'approved';
  INSERT INTO public.support_access_audit_events (
    clinic_id, request_id, grant_id, actor_user_id, support_user_id,
    event_type, categories, details
  ) VALUES (
    v_grant.clinic_id, v_grant.request_id, v_grant.id, v_actor_user_id,
    v_grant.support_user_id, 'revoked', v_grant.categories,
    pg_catalog.jsonb_build_object('reason_provided', p_reason IS NOT NULL)
  );
  RETURN TRUE;
END;
$function$;
ALTER FUNCTION public.revoke_support_access_grant(UUID, TEXT) OWNER TO postgres;

CREATE OR REPLACE FUNCTION public.read_support_patient_case(
  p_grant_id UUID,
  p_patient_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth, pg_temp
SET row_security = off
AS $function$
DECLARE
  v_user_id UUID;
  v_grant public.support_access_grants%ROWTYPE;
  v_patient JSONB;
  v_result JSONB := '{}'::JSONB;
  v_used_categories TEXT[] := ARRAY[]::TEXT[];
  v_data JSONB;
BEGIN
  v_user_id := private.get_current_user_id();
  IF v_user_id IS NULL OR NOT private.is_platform_staff() THEN
    RAISE EXCEPTION 'Platform support authorization required' USING ERRCODE = '42501';
  END IF;

  SELECT grant_row.* INTO v_grant
  FROM public.support_access_grants AS grant_row
  JOIN public.support_access_requests AS request_row ON request_row.id = grant_row.request_id
  JOIN public.platform_staff AS staff ON staff.user_id = grant_row.support_user_id
  WHERE grant_row.id = p_grant_id
    AND request_row.patient_id = p_patient_id
    AND grant_row.support_user_id = v_user_id
    AND staff.status = 'active'
    AND request_row.status = 'approved'
    AND grant_row.revoked_at IS NULL
    AND grant_row.starts_at <= pg_catalog.clock_timestamp()
    AND grant_row.expires_at > pg_catalog.clock_timestamp()
    AND grant_row.actions = ARRAY['read']::TEXT[]
    AND grant_row.read_only;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Support access is not active for this identity' USING ERRCODE = '42501';
  END IF;

  SELECT pg_catalog.jsonb_build_object(
    'id', patient_row.id,
    'first_name', patient_row.first_name,
    'last_name', patient_row.last_name,
    'phone', patient_row.phone,
    'email', patient_row.email,
    'gender', patient_row.gender,
    'date_of_birth', patient_row.date_of_birth
  ) INTO v_patient
  FROM public.patients AS patient_row
  WHERE patient_row.id = p_patient_id
    AND patient_row.clinic_id = v_grant.clinic_id
    AND patient_row.deleted_at IS NULL;
  IF v_patient IS NULL THEN
    RAISE EXCEPTION 'Patient is not in the approved clinic scope' USING ERRCODE = '42501';
  END IF;

  v_result := pg_catalog.jsonb_build_object('patient_id', p_patient_id);
  IF 'patient_demographics' = ANY(v_grant.categories) THEN
    v_result := v_result || pg_catalog.jsonb_build_object('patient', v_patient);
    v_used_categories := pg_catalog.array_append(v_used_categories, 'patient_demographics');
  END IF;
  IF 'clinical_profile' = ANY(v_grant.categories) THEN
    SELECT pg_catalog.jsonb_build_object(
      'blood_type', profile.blood_type,
      'allergies', profile.allergies,
      'chronic_conditions', profile.chronic_conditions,
      'emergency_contact_name', profile.emergency_contact_name,
      'emergency_contact_phone', profile.emergency_contact_phone,
      'insurance_provider', profile.insurance_provider,
      'insurance_number', profile.insurance_number
    ) INTO v_data
    FROM public.patient_profiles AS profile
    WHERE profile.patient_id = p_patient_id;
    IF v_data IS NOT NULL THEN
      v_result := v_result || pg_catalog.jsonb_build_object('clinical_profile', v_data);
    END IF;
    v_used_categories := pg_catalog.array_append(v_used_categories, 'clinical_profile');
  END IF;
  IF 'appointments' = ANY(v_grant.categories) THEN
    SELECT COALESCE(
      pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', recent.id,
        'appointment_number', recent.appointment_number,
        'status', recent.status,
        'start_time', recent.start_time,
        'end_time', recent.end_time,
        'timezone', recent.timezone
      ) ORDER BY recent.start_time DESC), '[]'::JSONB)
    INTO v_data
    FROM (
      SELECT appointment.id, appointment.appointment_number, appointment.status,
             appointment.start_time, appointment.end_time, appointment.timezone
      FROM public.appointments AS appointment
      WHERE appointment.patient_id = p_patient_id
        AND appointment.clinic_id = v_grant.clinic_id
        AND appointment.deleted_at IS NULL
      ORDER BY appointment.start_time DESC
      LIMIT 50
    ) AS recent;
    v_result := v_result || pg_catalog.jsonb_build_object('appointments', v_data);
    v_used_categories := pg_catalog.array_append(v_used_categories, 'appointments');
  END IF;
  IF 'clinical_notes' = ANY(v_grant.categories) THEN
    SELECT COALESCE(
      pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', recent.id,
        'record_type', recent.record_type,
        'title', recent.title,
        'content', recent.content,
        'created_at', recent.created_at
      ) ORDER BY recent.created_at DESC), '[]'::JSONB)
    INTO v_data
    FROM (
      SELECT record.id, record.record_type, record.title, record.content, record.created_at
      FROM public.medical_records AS record
      WHERE record.patient_id = p_patient_id
        AND record.clinic_id = v_grant.clinic_id
      ORDER BY record.created_at DESC
      LIMIT 25
    ) AS recent;
    v_result := v_result || pg_catalog.jsonb_build_object('clinical_notes', v_data);
    v_used_categories := pg_catalog.array_append(v_used_categories, 'clinical_notes');
  END IF;
  IF 'document_metadata' = ANY(v_grant.categories) THEN
    SELECT COALESCE(
      pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', recent.id,
        'file_type', recent.file_type,
        'file_size', recent.file_size,
        'classification', recent.classification,
        'created_at', recent.created_at
      ) ORDER BY recent.created_at DESC), '[]'::JSONB)
    INTO v_data
    FROM (
      SELECT attachment.id, attachment.file_type, attachment.file_size,
             attachment.classification, attachment.created_at
      FROM public.attachments AS attachment
      WHERE attachment.patient_id = p_patient_id
        AND attachment.clinic_id = v_grant.clinic_id
      ORDER BY attachment.created_at DESC
      LIMIT 50
    ) AS recent;
    v_result := v_result || pg_catalog.jsonb_build_object('document_metadata', v_data);
    v_used_categories := pg_catalog.array_append(v_used_categories, 'document_metadata');
  END IF;

  UPDATE public.support_access_grants
  SET last_used_at = pg_catalog.clock_timestamp()
  WHERE id = v_grant.id;
  INSERT INTO public.support_access_audit_events (
    clinic_id, request_id, grant_id, actor_user_id, support_user_id,
    event_type, categories, resource_type, resource_id, details
  ) VALUES (
    v_grant.clinic_id, v_grant.request_id, v_grant.id, v_user_id,
    v_user_id, 'read', v_used_categories, 'patient_case', p_patient_id,
    pg_catalog.jsonb_build_object('record_counts_limited', TRUE)
  );
  RETURN v_result;
END;
$function$;
ALTER FUNCTION public.read_support_patient_case(UUID, UUID) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.create_support_access_request(UUID, UUID, UUID, TEXT, TEXT[], TIMESTAMPTZ, TIMESTAMPTZ, TEXT[]) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.decide_support_access_request(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.revoke_support_access_grant(UUID, TEXT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.read_support_patient_case(UUID, UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_support_access_request(UUID, UUID, UUID, TEXT, TEXT[], TIMESTAMPTZ, TIMESTAMPTZ, TEXT[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.decide_support_access_request(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_support_access_grant(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.read_support_patient_case(UUID, UUID) TO authenticated;

-- Legacy impersonation records do not grant clinic-owner-approved access.
-- Disable new starts at the database boundary; existing sessions can still end.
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
  v_session public.impersonation_sessions%ROWTYPE;
BEGIN
  IF NOT private.is_platform_staff() THEN
    RAISE EXCEPTION 'Platform staff authorization required' USING ERRCODE = '42501';
  END IF;
  v_admin_user_id := private.get_current_user_id();
  IF p_action = 'start' THEN
    RAISE EXCEPTION 'Use clinic-approved support access requests' USING ERRCODE = '42501';
  ELSIF p_action = 'end' THEN
    SELECT * INTO v_session
    FROM public.impersonation_sessions
    WHERE admin_user_id = v_admin_user_id AND ended_at IS NULL
    ORDER BY started_at DESC
    LIMIT 1 FOR UPDATE;
    IF NOT FOUND THEN
      RETURN NULL;
    END IF;
    UPDATE public.impersonation_sessions
    SET ended_at = pg_catalog.clock_timestamp()
    WHERE id = v_session.id
    RETURNING * INTO v_session;
    INSERT INTO public.platform_events (event_type, severity, message, actor_id, clinic_id)
    VALUES ('impersonation_ended', 'info', 'Legacy impersonation session ended', v_admin_user_id, v_session.clinic_id);
    RETURN pg_catalog.to_jsonb(v_session);
  END IF;
  RAISE EXCEPTION 'Unsupported impersonation action' USING ERRCODE = '22023';
END;
$function$;
ALTER FUNCTION public.manage_impersonation(TEXT, UUID, UUID, TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.manage_impersonation(TEXT, UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.manage_impersonation(TEXT, UUID, UUID, TEXT) TO authenticated;

COMMIT;
