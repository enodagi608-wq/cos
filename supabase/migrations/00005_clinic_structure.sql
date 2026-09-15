-- COS Database: Clinic Structure
-- Core clinic, membership, and appointment sequencing tables.

CREATE TABLE clinics (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id         UUID REFERENCES organizations(id) ON DELETE SET NULL,
  name                    TEXT NOT NULL,
  slug                    TEXT UNIQUE NOT NULL,
  logo_url                TEXT,
  email                   TEXT,
  phone                   TEXT,
  country                 TEXT,
  city                    TEXT,
  address                 TEXT,
  timezone                TEXT NOT NULL DEFAULT 'Asia/Beirut',
  currency                TEXT DEFAULT 'USD',
  language                TEXT DEFAULT 'ar',
  status                  clinic_status NOT NULL DEFAULT 'trial',
  is_demo                 BOOLEAN DEFAULT FALSE,
  setup_completion        INTEGER DEFAULT 0 CHECK (setup_completion BETWEEN 0 AND 100),
  slot_interval_minutes   INTEGER DEFAULT 15,
  cancellation_window_minutes INTEGER DEFAULT 120,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at              TIMESTAMPTZ,
  deleted_by              UUID,
  deletion_reason         TEXT
);

COMMENT ON TABLE clinics IS 'Tenant clinics — each row is an independent clinic';

CREATE TABLE clinic_users (
  clinic_id     UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role          user_role NOT NULL,
  is_owner      BOOLEAN DEFAULT FALSE,
  status        TEXT DEFAULT 'active',
  invited_at    TIMESTAMPTZ,
  joined_at     TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (clinic_id, user_id)
);

COMMENT ON TABLE clinic_users IS 'Many-to-many: clinic membership with roles';

CREATE TABLE appointment_sequences (
  clinic_id     UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  year          INTEGER NOT NULL,
  last_number   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (clinic_id, year)
);

COMMENT ON TABLE appointment_sequences IS 'Per-clinic, per-year appointment number counter';

CREATE OR REPLACE FUNCTION generate_appointment_number(p_clinic_id UUID, p_year INTEGER DEFAULT EXTRACT(YEAR FROM now())::INTEGER)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  v_next_number INTEGER;
BEGIN
  INSERT INTO appointment_sequences (clinic_id, year, last_number)
  VALUES (p_clinic_id, p_year, 1)
  ON CONFLICT (clinic_id, year)
  DO UPDATE SET last_number = appointment_sequences.last_number + 1
  RETURNING last_number INTO v_next_number;

  RETURN 'APT-' || p_year::TEXT || '-' || LPAD(v_next_number::TEXT, 6, '0');
END;
$$;

COMMENT ON FUNCTION generate_appointment_number IS 'Atomic appointment number generator with per-clinic sequences';
