import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  resolve(
    dirname(fileURLToPath(import.meta.url)),
    '../../../../../../supabase/migrations/00028_lock_down_tag_and_analytics_tables.sql',
  ),
  'utf8',
);

describe('migration 00028 public table access', () => {
  it('enables RLS and removes anonymous access from tenant data', () => {
    for (const table of [
      'analytics_daily',
      'patient_tags',
      'patient_patient_tags',
      'specialties',
    ]) {
      expect(migration).toContain(
        `ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY`,
      );
    }

    expect(migration).toMatch(/REVOKE ALL ON TABLE[\s\S]*?FROM PUBLIC, anon, authenticated/);
    for (const table of [
      'analytics_daily',
      'patient_tags',
      'patient_patient_tags',
      'specialties',
    ]) {
      expect(migration).toMatch(
        new RegExp(`REVOKE ALL ON TABLE[\\s\\S]*?public\\.${table}[,\\s]`),
      );
    }
    expect(migration).toContain(
      'GRANT SELECT ON TABLE public.specialties TO anon, authenticated',
    );
    expect(migration).not.toMatch(
      /GRANT [^;]+ON TABLE public\.(?:analytics_daily|patient_patient_tags)[^;]*TO anon/,
    );
  });

  it('keeps patient tags and assignments within the active clinic', () => {
    expect(migration).toContain('patient_tags_clinic_access');
    expect(migration).toContain('patient_tags_clinic_manage');
    expect(migration).toContain('patient_patient_tags_clinic_access');
    expect(migration).toContain('patient_patient_tags_clinic_update');
    expect(migration).toContain('p.clinic_id = public.get_current_clinic_id()');
    expect(migration).toContain('t.clinic_id = p.clinic_id');
    expect(migration).toContain('private.user_has_any_role(');
  });
});
