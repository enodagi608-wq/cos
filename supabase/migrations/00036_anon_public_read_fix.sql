-- COS Database: restore anonymous public read for published tenant content.
--
-- Root cause: the *_tenant_isolation policies on clinics, services, working_hours
-- and holidays were created WITHOUT a role clause (line in 00014_rls_policies.sql),
-- so they apply to PUBLIC (including the anon role). Each of these policies calls
-- public.get_current_clinic_id() and private.user_has_role(). Migration 00021
-- revoked EXECUTE on those helpers from anon (they are only granted to authenticated).
--
-- PostgreSQL OR-combines permissive policies, but evaluates every policy's
-- expression, so an anonymous SELECT on these tables aborts with
-- "permission denied for function get_current_clinic_id" instead of falling
-- through to the *_public_read policy. This broke every anonymous directory and
-- booking page (clinic profile, doctor profile, booking wizard) which read
-- through the anon Supabase client under RLS.
--
-- Fix: scope the tenant-isolation policies to authenticated only. The
-- *_public_read policies (created in 00018) continue to serve anonymous traffic;
-- no new EXECUTE grants are exposed to anon (least privilege preserved).
--
-- Forward-only.

-- =============================================
-- clinics
-- =============================================
DROP POLICY IF EXISTS clinics_tenant_isolation ON public.clinics;

CREATE POLICY clinics_tenant_isolation
  ON public.clinics
  FOR ALL TO authenticated
  USING (
    id = public.get_current_clinic_id()
    OR private.user_has_role(id, 'super_admin'::public.user_role)
  )
  WITH CHECK (
    id = public.get_current_clinic_id()
    OR private.user_has_role(id, 'super_admin'::public.user_role)
  );

-- =============================================
-- services
-- =============================================
DROP POLICY IF EXISTS services_tenant_isolation ON public.services;

CREATE POLICY services_tenant_isolation
  ON public.services
  FOR ALL TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    OR private.user_has_role(clinic_id, 'super_admin'::public.user_role)
  )
  WITH CHECK (
    clinic_id = public.get_current_clinic_id()
    OR private.user_has_role(clinic_id, 'super_admin'::public.user_role)
  );

-- =============================================
-- working_hours
-- =============================================
DROP POLICY IF EXISTS working_hours_tenant_isolation ON public.working_hours;

CREATE POLICY working_hours_tenant_isolation
  ON public.working_hours
  FOR ALL TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    OR private.user_has_role(clinic_id, 'super_admin'::public.user_role)
  )
  WITH CHECK (
    clinic_id = public.get_current_clinic_id()
    OR private.user_has_role(clinic_id, 'super_admin'::public.user_role)
  );

-- =============================================
-- holidays
-- =============================================
DROP POLICY IF EXISTS holidays_tenant_isolation ON public.holidays;

CREATE POLICY holidays_tenant_isolation
  ON public.holidays
  FOR ALL TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    OR private.user_has_role(clinic_id, 'super_admin'::public.user_role)
  )
  WITH CHECK (
    clinic_id = public.get_current_clinic_id()
    OR private.user_has_role(clinic_id, 'super_admin'::public.user_role)
  );
