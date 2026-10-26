ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS consent_for_treatment BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS consent_for_data_processing BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.patients
  ALTER COLUMN consent_for_contact SET DEFAULT FALSE;