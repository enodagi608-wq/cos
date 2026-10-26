import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  resolve(
    dirname(fileURLToPath(import.meta.url)),
    '../../../../../../supabase/migrations/00030_patient_consent_and_name_contract.sql',
  ),
  'utf8',
);

describe('migration 00030 patient signup contract', () => {
  it('adds consent fields with opt-out defaults and preserves existing name columns', () => {
    expect(migration).toContain('consent_for_treatment BOOLEAN NOT NULL DEFAULT FALSE');
    expect(migration).toContain('consent_for_data_processing BOOLEAN NOT NULL DEFAULT FALSE');
    expect(migration).toContain('ALTER COLUMN consent_for_contact SET DEFAULT FALSE');
    expect(migration).not.toMatch(/DROP COLUMN|RENAME COLUMN/);
  });
});