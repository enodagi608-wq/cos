-- COS Database: Phase 1 — Identity & RLS Fixes
-- Fixes critical identity mismatch between auth.users and public.users,
-- establishes secure RLS boundaries, and introduces secure tenant creation.

-- SECURITY DEFINER membership lookups must execute as a BYPASSRLS role. With
-- row_security=off below, an unexpected owner/configuration fails closed.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_roles
    WHERE rolname = 'postgres' AND rolbypassrls
  ) THEN
    RAISE EXCEPTION 'Migration requires the postgres role to have BYPASSRLS';
  END IF;
END;
$$;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated;

-- Move existing helpers in place so prior RLS policy dependencies continue
-- referencing the same function objects after their schema changes.
ALTER FUNCTION public.user_has_role(UUID, public.user_role) SET SCHEMA private;
ALTER FUNCTION public.user_has_any_role(UUID, public.user_role[]) SET SCHEMA private;
ALTER FUNCTION public.is_platform_staff() SET SCHEMA private;

-- =============================================
-- 1. SECURE INTERNAL USER LOOKUP
-- =============================================
CREATE OR REPLACE FUNCTION private.get_current_user_id()
RETURNS UUID
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = off
AS $$
  SELECT u.id
  FROM public.users AS u
  WHERE u.auth_uid = auth.uid()
  LIMIT 1;
$$;
ALTER FUNCTION private.get_current_user_id() OWNER TO postgres;

-- =============================================
-- 2. NON-RECURSIVE MEMBERSHIP HELPER
-- =============================================
-- The postgres owner has BYPASSRLS; row_security=off makes misconfiguration
-- raise an error rather than evaluate clinic_users policies recursively.
CREATE OR REPLACE FUNCTION private.get_my_clinic_memberships()
RETURNS TABLE(clinic_id UUID, role public.user_role)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = off
AS $$
  SELECT cu.clinic_id, cu.role
  FROM public.clinic_users AS cu
  JOIN public.users AS u ON u.id = cu.user_id
  WHERE u.auth_uid = auth.uid()
    AND cu.status = 'active';
$$;
ALTER FUNCTION private.get_my_clinic_memberships() OWNER TO postgres;

-- =============================================
-- 3. FIX IDENTITY MISMATCH IN HELPER FUNCTIONS
-- =============================================
CREATE OR REPLACE FUNCTION private.user_has_role(p_clinic_id UUID, p_role public.user_role)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = off
AS $$
  SELECT EXISTS (
    SELECT 1 FROM private.get_my_clinic_memberships()
    WHERE clinic_id = p_clinic_id AND role = p_role
  );
$$;
ALTER FUNCTION private.user_has_role(UUID, public.user_role) OWNER TO postgres;

CREATE OR REPLACE FUNCTION private.user_has_any_role(p_clinic_id UUID, p_roles public.user_role[])
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = off
AS $$
  SELECT EXISTS (
    SELECT 1 FROM private.get_my_clinic_memberships()
    WHERE clinic_id = p_clinic_id AND role = ANY(p_roles)
  );
$$;
ALTER FUNCTION private.user_has_any_role(UUID, public.user_role[]) OWNER TO postgres;

CREATE OR REPLACE FUNCTION private.is_platform_staff()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = off
AS $$
  SELECT EXISTS (
    SELECT 1 FROM private.get_my_clinic_memberships()
    WHERE role IN ('super_admin'::public.user_role, 'support'::public.user_role)
  );
$$;
ALTER FUNCTION private.is_platform_staff() OWNER TO postgres;

CREATE OR REPLACE FUNCTION private.can_read_clinic_membership(p_user_id UUID, p_clinic_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = off
AS $$
  SELECT (
      p_user_id = private.get_current_user_id()
      AND EXISTS (
        SELECT 1
        FROM private.get_my_clinic_memberships() AS own
        WHERE own.clinic_id = p_clinic_id
      )
    )
    OR private.is_platform_staff()
    OR EXISTS (
      SELECT 1
      FROM private.get_my_clinic_memberships() AS m
      WHERE m.clinic_id = p_clinic_id
        AND m.role IN ('owner'::public.user_role, 'manager'::public.user_role)
    );
$$;
ALTER FUNCTION private.can_read_clinic_membership(UUID, UUID) OWNER TO postgres;

CREATE OR REPLACE FUNCTION private.can_read_organization(p_organization_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = off
AS $$
  SELECT private.is_platform_staff()
    OR EXISTS (
      SELECT 1
      FROM public.clinics AS c
      JOIN private.get_my_clinic_memberships() AS m ON m.clinic_id = c.id
      WHERE c.organization_id = p_organization_id
    );
$$;
ALTER FUNCTION private.can_read_organization(UUID) OWNER TO postgres;

-- =============================================
-- 3A. HARDEN ACTIVE CLINIC CONTEXT
-- =============================================
-- Preserve the existing function objects so stored RLS policy dependencies
-- continue to reference the same objects after their implementations change.
CREATE OR REPLACE FUNCTION public.set_active_clinic(p_clinic_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = off
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM private.get_my_clinic_memberships() AS m
    WHERE m.clinic_id = p_clinic_id
  ) THEN
    PERFORM set_config('app.active_clinic_id', p_clinic_id::TEXT, true);
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$$;
ALTER FUNCTION public.set_active_clinic(UUID) OWNER TO postgres;

CREATE OR REPLACE FUNCTION public.get_current_clinic_id()
RETURNS UUID
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = off
AS $$
  WITH requested_context AS (
    SELECT CASE
      WHEN current_setting('app.active_clinic_id', true) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
      THEN current_setting('app.active_clinic_id', true)::UUID
    END AS clinic_id
  )
  SELECT COALESCE(
    (
      SELECT m.clinic_id
      FROM requested_context AS r
      JOIN private.get_my_clinic_memberships() AS m ON m.clinic_id = r.clinic_id
    ),
    (
      SELECT m.clinic_id
      FROM private.get_my_clinic_memberships() AS m
      ORDER BY CASE m.role
        WHEN 'owner'::public.user_role THEN 0
        ELSE 1
      END, m.clinic_id
      LIMIT 1
    )
  );
$$;
ALTER FUNCTION public.get_current_clinic_id() OWNER TO postgres;

REVOKE ALL ON FUNCTION public.set_active_clinic(UUID) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_current_clinic_id() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_active_clinic(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_current_clinic_id() TO authenticated;

-- Private schema is not exposed by the Supabase Data API. The low-level
-- membership lookups remain uncallable by API roles; authenticated receives
-- only the policy predicates and role helpers required by existing RLS rules.
REVOKE ALL ON FUNCTION private.get_current_user_id() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.get_my_clinic_memberships() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.user_has_role(UUID, public.user_role) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.user_has_any_role(UUID, public.user_role[]) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.is_platform_staff() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.can_read_clinic_membership(UUID, UUID) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.can_read_organization(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.user_has_role(UUID, public.user_role) TO authenticated;
GRANT EXECUTE ON FUNCTION private.user_has_any_role(UUID, public.user_role[]) TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_platform_staff() TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_read_clinic_membership(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_read_organization(UUID) TO authenticated;

-- =============================================
-- 4. FIX USERS RLS
-- =============================================
DROP POLICY IF EXISTS users_select ON users;
DROP POLICY IF EXISTS users_update ON users;
DROP POLICY IF EXISTS users_insert ON users;

CREATE POLICY users_select ON users
  FOR SELECT TO authenticated
  USING (auth_uid = auth.uid() OR private.is_platform_staff());

CREATE POLICY users_update ON users
  FOR UPDATE TO authenticated
  USING (auth_uid = auth.uid() OR private.is_platform_staff());

-- =============================================
-- 5. AUTH -> USERS TRIGGER (POSITIVE ALLOWLIST)
-- =============================================
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = off
AS $$
DECLARE
  v_role TEXT;
  v_display_name TEXT;
BEGIN
  v_role := NEW.raw_user_meta_data->>'role';

  -- Positive allowlist: Only explicitly authorized staff roles create a public.users row.
  -- Patients and unknown roles are strictly excluded.
  IF v_role = 'owner' THEN
    -- Fallback display name to organization name or email prefix
    v_display_name := COALESCE(
      NEW.raw_user_meta_data->>'organization_name',
      split_part(NEW.email, '@', 1),
      'User'
    );

    INSERT INTO public.users (auth_uid, email, display_name)
    VALUES (NEW.id, NEW.email, v_display_name)
    ON CONFLICT (auth_uid) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;
ALTER FUNCTION public.handle_new_auth_user() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- =============================================
-- 6. FIX CLINIC_USERS RLS
-- =============================================
DROP POLICY IF EXISTS clinic_users_select ON clinic_users;
DROP POLICY IF EXISTS clinic_users_insert ON clinic_users;
DROP POLICY IF EXISTS clinic_users_update ON clinic_users;
DROP POLICY IF EXISTS clinic_users_insert_platform ON clinic_users;

-- VISIBILITY: Users can see their own memberships, platform staff can see all,
-- and clinic owners/managers can see all memberships within their clinic.
CREATE POLICY clinic_users_select ON clinic_users
  FOR SELECT TO authenticated
  USING (private.can_read_clinic_membership(user_id, clinic_id));

-- Direct client membership mutations are denied. The controlled clinic-creation
-- RPC below is SECURITY DEFINER and creates only its caller's owner membership.
REVOKE INSERT, UPDATE, DELETE ON TABLE public.clinic_users FROM anon, authenticated;

-- =============================================
-- 7. SECURE ORGANIZATIONS RLS
-- =============================================
DROP POLICY IF EXISTS organizations_select ON organizations;

CREATE POLICY organizations_select ON organizations
  FOR SELECT TO authenticated
  USING (private.can_read_organization(id));

-- =============================================
-- 8. SECURE TENANT CREATION
-- =============================================
CREATE OR REPLACE FUNCTION public.create_clinic_for_current_user(
  p_name TEXT,
  p_address TEXT,
  p_phone TEXT
) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = off
AS $$
DECLARE
  v_user_id UUID;
  v_org_id UUID;
  v_clinic_id UUID;
  v_org_slug TEXT;
  v_clinic_slug TEXT;
  v_email TEXT;
BEGIN
  -- Resolve internal user
  v_user_id := private.get_current_user_id();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Internal user not found for current session';
  END IF;

  SELECT email INTO v_email FROM public.users WHERE id = v_user_id;

  -- Generate simple slugs (In a production system with high volume, use a robust collision resolver)
  v_org_slug := lower(regexp_replace(p_name, '[^a-zA-Z0-9]+', '-', 'g')) || '-' || substr(md5(random()::text), 1, 6);
  v_clinic_slug := v_org_slug;

  -- 1. Create Organization
  INSERT INTO public.organizations (name, slug, email, phone)
  VALUES (p_name, v_org_slug, v_email, p_phone)
  RETURNING id INTO v_org_id;

  -- 2. Create Clinic
  INSERT INTO public.clinics (organization_id, name, slug, address, phone, timezone, status)
  VALUES (v_org_id, p_name, v_clinic_slug, p_address, p_phone, 'Asia/Beirut', 'trial')
  RETURNING id INTO v_clinic_id;

  -- 3. Create Clinic User (Owner)
  INSERT INTO public.clinic_users (clinic_id, user_id, role, is_owner, status)
  VALUES (v_clinic_id, v_user_id, 'owner'::public.user_role, true, 'active');

  -- 4. Initialize Appointment Sequence
  INSERT INTO public.appointment_sequences (clinic_id, year, last_number)
  VALUES (v_clinic_id, EXTRACT(YEAR FROM now())::INTEGER, 0);

  RETURN v_clinic_id;
END;
$$;
ALTER FUNCTION public.create_clinic_for_current_user(TEXT, TEXT, TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.create_clinic_for_current_user(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_clinic_for_current_user(TEXT, TEXT, TEXT) TO authenticated;
