-- COS Database: Organizations
-- Multi-clinic grouping for hospital groups and medical chains.

CREATE TABLE organizations (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL,
  slug          TEXT UNIQUE NOT NULL,
  logo_url      TEXT,
  email         TEXT,
  phone         TEXT,
  country       TEXT,
  status        TEXT DEFAULT 'active',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at    TIMESTAMPTZ
);

COMMENT ON TABLE organizations IS 'Multi-clinic groups (e.g. Al Noor Medical Group)';
