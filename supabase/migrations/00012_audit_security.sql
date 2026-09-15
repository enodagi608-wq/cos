-- COS Database: Audit, Data Access Logs & Analytics

CREATE TABLE audit_logs (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id     UUID REFERENCES clinics(id),
  user_id       UUID REFERENCES users(id),
  action        TEXT NOT NULL,
  entity_type   TEXT NOT NULL,
  entity_id     UUID,
  old_values    JSONB,
  new_values    JSONB,
  ip_address    INET,
  user_agent    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE audit_logs IS 'Immutable business action audit trail';

CREATE TABLE data_access_logs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id       UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES users(id),
  action          TEXT NOT NULL,
  entity_type     TEXT NOT NULL,
  entity_id       UUID NOT NULL,
  classification  data_classification NOT NULL,
  reason          TEXT,
  ip_address      INET,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE data_access_logs IS 'APPEND-ONLY. Records every access to sensitive/restricted patient data for compliance.';

CREATE TABLE analytics_daily (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id           UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  date                DATE NOT NULL,
  total_appointments  INTEGER DEFAULT 0,
  completed           INTEGER DEFAULT 0,
  cancelled           INTEGER DEFAULT 0,
  no_shows            INTEGER DEFAULT 0,
  new_patients        INTEGER DEFAULT 0,
  total_patients      INTEGER DEFAULT 0,
  revenue             DECIMAL(12,2) DEFAULT 0,
  UNIQUE (clinic_id, date)
);
