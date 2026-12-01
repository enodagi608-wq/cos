-- =============================================
-- 00049: User & Patient Lebanon Location Settings
-- =============================================

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS governorate TEXT,
  ADD COLUMN IF NOT EXISTS area TEXT,
  ADD COLUMN IF NOT EXISTS city TEXT,
  ADD COLUMN IF NOT EXISTS location_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS location_lng DOUBLE PRECISION;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'users_lebanon_location_bounds_chk'
  ) THEN
    ALTER TABLE public.users
      ADD CONSTRAINT users_lebanon_location_bounds_chk
      CHECK (
        (location_lat IS NULL AND location_lng IS NULL)
        OR (
          location_lat BETWEEN 33.04 AND 34.72
          AND location_lng BETWEEN 35.05 AND 36.68
        )
      ) NOT VALID;
  END IF;
END $$;

ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS governorate TEXT,
  ADD COLUMN IF NOT EXISTS area TEXT,
  ADD COLUMN IF NOT EXISTS city TEXT;
