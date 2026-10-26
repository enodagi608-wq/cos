import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  resolve(
    dirname(fileURLToPath(import.meta.url)),
    '../../../../../../supabase/migrations/00033_one_active_impersonation_per_admin.sql',
  ),
  'utf8',
);

describe('migration 00033 impersonation concurrency invariant', () => {
  it('uses a partial unique index and fails safely on existing duplicate active sessions', () => {
    expect(migration).toContain('CREATE UNIQUE INDEX IF NOT EXISTS impersonation_sessions_one_active_per_admin_idx');
    expect(migration).toContain('WHERE ended_at IS NULL');
    expect(migration).toContain('HAVING count(*) > 1');
    expect(migration).toContain('Cannot enforce active impersonation uniqueness');
    expect(migration).toContain('expires_at TIMESTAMPTZ');
    expect(migration).toContain("expires_at <= pg_catalog.clock_timestamp()");
    expect(migration).toContain("pg_catalog.clock_timestamp() + INTERVAL '1 hour'");
    expect(migration).not.toMatch(/DELETE FROM public\.impersonation_sessions/i);
  });
});