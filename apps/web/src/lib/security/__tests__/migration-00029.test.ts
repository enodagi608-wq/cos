import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  resolve(
    dirname(fileURLToPath(import.meta.url)),
    '../../../../../../supabase/migrations/00029_harden_audit_log_writes.sql',
  ),
  'utf8',
);

describe('migration 00029 audit log authorization', () => {
  it('allows authenticated audit inserts only for the current internal user and clinic', () => {
    expect(migration).toContain('GRANT INSERT ON TABLE public.audit_logs TO authenticated');
    expect(migration).toContain('private.can_insert_audit_log(user_id, clinic_id)');
    expect(migration).toContain('p_user_id = private.get_current_user_id()');
    expect(migration).toContain("cu.status = 'active'");
    expect(migration).toContain('SET row_security = off');
    expect(migration).toMatch(/REVOKE ALL ON TABLE public\.audit_logs[\s\S]*?FROM PUBLIC, anon, authenticated/);
  });

  it('removes client writes to sensitive data-access logs', () => {
    expect(migration).toMatch(/REVOKE ALL ON TABLE public\.data_access_logs[\s\S]*?FROM PUBLIC, anon, authenticated/);
    expect(migration).not.toMatch(/CREATE POLICY data_access_logs_insert/);
    expect(migration).toContain('CREATE POLICY data_access_logs_select');
  });
});
