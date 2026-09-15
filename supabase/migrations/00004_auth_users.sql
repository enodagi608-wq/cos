-- COS Database: Auth & Users

-- Users table linked to Supabase Auth
CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_uid      UUID UNIQUE,
  email         TEXT UNIQUE NOT NULL,
  phone         TEXT,
  display_name  TEXT NOT NULL,
  avatar        TEXT,
  status        TEXT DEFAULT 'active',
  last_login    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE users IS 'Platform users linked to Supabase Auth';
