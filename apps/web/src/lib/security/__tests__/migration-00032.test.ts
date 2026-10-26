import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  resolve(
    dirname(fileURLToPath(import.meta.url)),
    '../../../../../../supabase/migrations/00032_secure_appointment_history.sql',
  ),
  'utf8',
);

describe('migration 00032 appointment history security', () => {
  it('derives history from database mutations and the authenticated internal actor', () => {
    expect(migration).toContain('private.get_current_user_id()');
    expect(migration).toContain('changed_by_patient_id');
    expect(migration).toContain('CREATE TRIGGER appointments_guard_and_record_history');
    expect(migration).toContain('INSERT INTO public.appointment_status_history');
    expect(migration).toContain('INSERT INTO public.appointment_reschedule_history');
    expect(migration).toContain('pg_catalog.clock_timestamp()');
  });

  it('rejects invalid transitions and removes direct API write access to history', () => {
    expect(migration).toContain("USING ERRCODE = '23514'");
    expect(migration).toContain('REVOKE INSERT, UPDATE, DELETE ON TABLE');
    expect(migration).toContain('FROM PUBLIC, anon, authenticated, service_role');
    expect(migration).toContain('DROP POLICY IF EXISTS appointment_status_history_append');
    expect(migration).toContain('DROP POLICY IF EXISTS appointment_reschedule_history_append');
  });
});