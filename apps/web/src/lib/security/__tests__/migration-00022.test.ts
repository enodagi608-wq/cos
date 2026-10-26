import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const migrationPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../../../supabase/migrations/00022_security_boundary_fixes.sql',
);
const migration = readFileSync(migrationPath, 'utf8');
const usageHelper = readFileSync(
  resolve(dirname(fileURLToPath(import.meta.url)), '../../billing/usage.ts'),
  'utf8',
);
const patientAuthRoute = readFileSync(
  resolve(
    dirname(fileURLToPath(import.meta.url)),
    '../../../app/api/public/auth/route.ts',
  ),
  'utf8',
);

describe('migration 00022 security boundaries', () => {
  it('drops patient appointment reassignment and validates all tenant references', () => {
    expect(migration).toContain('DROP POLICY IF EXISTS appointments_patient_update');
    expect(migration).toContain('private.patient_appointment_matches_clinic(');
    expect(migration).toContain('private.appointment_references_match_clinic(');
    expect(migration).toMatch(/p\.clinic_id = p_clinic_id/);
    expect(migration).toMatch(/d\.clinic_id = p_clinic_id/);
    expect(migration).toMatch(/s\.clinic_id = p_clinic_id/);
    expect(migration).toContain('DROP POLICY IF EXISTS appointments_insert_policy');
    expect(migration).toContain('DROP POLICY IF EXISTS appointments_update_receptionist');
    expect(migration).toMatch(
      /CREATE POLICY appointments_insert[\s\S]*?appointment_references_match_clinic/,
    );
    expect(migration).toMatch(
      /CREATE POLICY appointments_update_receptionist[\s\S]*?WITH CHECK[\s\S]*?appointment_references_match_clinic/,
    );
  });

  it('prevents moving patient records between clinics', () => {
    expect(migration).toContain('patients_prevent_clinic_reassignment');
    expect(migration).toContain('patients_prevent_auth_link_insert');
    expect(migration).toMatch(/NEW\.clinic_id IS DISTINCT FROM OLD\.clinic_id/);
    expect(migration).toMatch(/NEW\.auth_uid IS DISTINCT FROM OLD\.auth_uid/);
    expect(migration).toMatch(/TG_OP = 'INSERT' AND NEW\.auth_uid IS NOT NULL/);
    expect(migration).toContain("auth.role() IS DISTINCT FROM 'service_role'");
    expect(migration).toContain('DROP POLICY IF EXISTS patients_tenant_isolation');
  });

  it('removes broad patient and doctor CRUD policies', () => {
    expect(migration).toContain('DROP POLICY IF EXISTS patients_tenant_isolation');
    expect(migration).toContain('DROP POLICY IF EXISTS doctors_tenant_isolation');
    expect(migration).toContain('DROP POLICY IF EXISTS doctors_soft_delete_policy');
    const patientSelect = migration.match(
      /CREATE POLICY patients_clinic_select[\s\S]*?;/,
    )?.[0];
    expect(patientSelect).toBeDefined();
    expect(patientSelect).not.toContain("'receptionist'");
    expect(migration).not.toMatch(
      /CREATE POLICY doctors_tenant_isolation[\s\S]*?FOR ALL/,
    );
  });

  it('limits medical records to public classification, authorized roles, or the treating doctor', () => {
    expect(migration).toContain(
      "classification = 'public'::public.data_classification",
    );
    expect(migration).toContain('private.is_current_doctor(doctor_id, clinic_id)');
    expect(migration).toContain('d.user_id = private.get_current_user_id()');
    expect(migration).not.toMatch(/d\.user_id\s*=\s*auth\.uid\(\)/);
  });

  it('requires patient reviews to remain pending until staff moderation', () => {
    expect(migration).toContain('DROP POLICY IF EXISTS reviews_patient_insert');
    expect(migration).toContain('DROP POLICY IF EXISTS reviews_insert');
    expect(migration).toContain('DROP POLICY IF EXISTS reviews_update');
    expect(migration).toMatch(
      /CREATE POLICY reviews_patient_insert[\s\S]*?status = 'pending'[\s\S]*?;/,
    );
    expect(migration).toMatch(
      /CREATE POLICY reviews_update[\s\S]*?WITH CHECK[\s\S]*?status = 'pending'/,
    );
  });

  it('restricts usage counter RPC execution to service_role and rejects invalid increments', () => {
    expect(migration).toMatch(/p_quantity IS NULL OR p_quantity <= 0/);
    expect(migration).toContain("auth.role() IS DISTINCT FROM 'service_role'");
    expect(migration).toMatch(
      /REVOKE ALL ON FUNCTION public\.increment_usage_counter[\s\S]*?FROM PUBLIC, anon, authenticated, service_role/,
    );
    expect(migration).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.increment_usage_counter[\s\S]*?TO service_role/,
    );
    expect(usageHelper.match(/getServiceClient\(\)\.rpc\('increment_usage_counter'/g))
      .toHaveLength(2);
  });

  it('does not automatically attach signup identities to existing patients', () => {
    expect(patientAuthRoute).not.toMatch(/\.from\('patients'\)[\s\S]*?\.update\(\{\s*auth_uid:/);
    expect(patientAuthRoute).not.toContain('.or(`email.eq.');
    expect(patientAuthRoute).toContain('A clinic is required to create a patient account.');
    expect(patientAuthRoute.indexOf('A clinic is required')).toBeLessThan(
      patientAuthRoute.indexOf('supabase.auth.signUp'),
    );
    expect(patientAuthRoute.indexOf('Clinic not found')).toBeLessThan(
      patientAuthRoute.indexOf('supabase.auth.signUp'),
    );
  });
});
