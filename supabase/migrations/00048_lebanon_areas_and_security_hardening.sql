-- =============================================
-- 00048: Lebanon Areas Support + Security Hardening
-- =============================================

ALTER TABLE public.clinics
  ADD COLUMN IF NOT EXISTS governorate TEXT,
  ADD COLUMN IF NOT EXISTS area TEXT;

-- Backfill any blank country/timezone values cleanly for Lebanon-only operations
UPDATE public.clinics
SET country = 'Lebanon'
WHERE country IS NULL OR trim(country) = '';

UPDATE public.clinics
SET timezone = 'Asia/Beirut'
WHERE timezone IS NULL OR trim(timezone) = '';

-- Enforce Lebanon country at the database layer for new/updated clinics
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'clinics_country_lebanon_chk'
  ) THEN
    ALTER TABLE public.clinics
      ADD CONSTRAINT clinics_country_lebanon_chk
      CHECK (
        country IS NULL
        OR lower(trim(country)) IN ('lebanon', 'lb', 'lbn', 'لبنان')
      ) NOT VALID;
  END IF;
END $$;

-- Search & nearby discovery indexes
CREATE INDEX IF NOT EXISTS idx_clinics_lebanon_area
  ON public.clinics (is_published, governorate, area)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_clinics_geo_coords
  ON public.clinics (map_lat, map_lng)
  WHERE deleted_at IS NULL AND map_lat IS NOT NULL AND map_lng IS NOT NULL;

-- Recreate clinic onboarding RPC to enforce Lebanon + Asia/Beirut + optional area/governorate
DROP FUNCTION IF EXISTS public.create_clinic_for_current_user(TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.create_clinic_for_current_user(
  p_name TEXT,
  p_address TEXT,
  p_phone TEXT,
  p_city TEXT DEFAULT NULL,
  p_area TEXT DEFAULT NULL,
  p_governorate TEXT DEFAULT NULL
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
  v_user_id := private.get_current_user_id();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Internal user not found for current session';
  END IF;

  SELECT email INTO v_email FROM public.users WHERE id = v_user_id;

  v_org_slug := lower(regexp_replace(p_name, '[^a-zA-Z0-9]+', '-', 'g')) || '-' || substr(md5(random()::text), 1, 6);
  v_clinic_slug := v_org_slug;

  INSERT INTO public.organizations (name, slug, email, phone)
  VALUES (p_name, v_org_slug, v_email, p_phone)
  RETURNING id INTO v_org_id;

  INSERT INTO public.clinics (
    organization_id,
    name,
    slug,
    address,
    phone,
    country,
    city,
    governorate,
    area,
    timezone,
    currency,
    status
  )
  VALUES (
    v_org_id,
    p_name,
    v_clinic_slug,
    p_address,
    p_phone,
    'Lebanon',
    NULLIF(trim(COALESCE(p_city, '')), ''),
    NULLIF(trim(COALESCE(p_governorate, '')), ''),
    NULLIF(trim(COALESCE(p_area, '')), ''),
    'Asia/Beirut',
    'USD',
    'trial'
  )
  RETURNING id INTO v_clinic_id;

  INSERT INTO public.clinic_users (clinic_id, user_id, role, is_owner, status)
  VALUES (v_clinic_id, v_user_id, 'owner'::public.user_role, true, 'active');

  INSERT INTO public.appointment_sequences (clinic_id, year, last_number)
  VALUES (v_clinic_id, EXTRACT(YEAR FROM now())::INTEGER, 0);

  RETURN v_clinic_id;
END;
$$;

ALTER FUNCTION public.create_clinic_for_current_user(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.create_clinic_for_current_user(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_clinic_for_current_user(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;
