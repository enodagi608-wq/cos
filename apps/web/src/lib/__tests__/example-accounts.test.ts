import { describe, expect, it } from 'vitest';
import {
  EXAMPLE_TEST_ACCOUNTS,
  PLACEHOLDER_APPOINTMENTS,
  PLACEHOLDER_CLINIC,
  PLACEHOLDER_ORGANIZATION,
  PLACEHOLDER_PATIENTS,
  type ExampleAccountRole,
} from '@cos/shared';
import { LEBANON_AREAS, LEBANON_GOVERNORATES } from '@/lib/lebanon/areas';

const ALL_EXPECTED_ROLES: ExampleAccountRole[] = [
  'super_admin',
  'support',
  'owner',
  'manager',
  'doctor',
  'receptionist',
  'nurse',
  'patient',
];

describe('example test accounts & Lebanon placeholder clinic', () => {
  it('provides one unique example account for every platform, clinic, and patient role', () => {
    const roles = EXAMPLE_TEST_ACCOUNTS.map((a) => a.role);
    expect(roles).toHaveLength(ALL_EXPECTED_ROLES.length);
    for (const expectedRole of ALL_EXPECTED_ROLES) {
      expect(roles).toContain(expectedRole);
    }

    const emails = EXAMPLE_TEST_ACCOUNTS.map((a) => a.email.toLowerCase());
    expect(new Set(emails).size).toBe(EXAMPLE_TEST_ACCOUNTS.length);

    for (const account of EXAMPLE_TEST_ACCOUNTS) {
      expect(account.email).toMatch(/@cos-demo\.lb$/);
      expect(account.landingPath.startsWith('/')).toBe(true);
      expect(account.loginPath.startsWith('/')).toBe(true);
      // Security guarantee: no plaintext passwords stored in client/shared directory
      expect('password' in account).toBe(false);
    }
  });

  it('defines a Lebanon-only placeholder clinic inside valid Lebanese governorate & area bounds', () => {
    expect(PLACEHOLDER_ORGANIZATION.country).toBe('Lebanon');
    expect(PLACEHOLDER_CLINIC.country).toBe('Lebanon');
    expect(PLACEHOLDER_CLINIC.timezone).toBe('Asia/Beirut');
    expect(PLACEHOLDER_CLINIC.slug).toBe('cedars-care-beirut');

    const gov = LEBANON_GOVERNORATES.find((g) => g.id === PLACEHOLDER_CLINIC.governorate);
    expect(gov).toBeDefined();

    const area = LEBANON_AREAS.find(
      (a) => a.governorateId === PLACEHOLDER_CLINIC.governorate && a.nameEn === PLACEHOLDER_CLINIC.area,
    );
    expect(area).toBeDefined();

    expect(PLACEHOLDER_CLINIC.mapLat).toBeGreaterThanOrEqual(33.04);
    expect(PLACEHOLDER_CLINIC.mapLat).toBeLessThanOrEqual(34.72);
    expect(PLACEHOLDER_CLINIC.mapLng).toBeGreaterThanOrEqual(35.05);
    expect(PLACEHOLDER_CLINIC.mapLng).toBeLessThanOrEqual(36.68);
  });

  it('includes bookable doctors, services, patient profile, and sample QR confirmation token', () => {
    expect(PLACEHOLDER_CLINIC.doctors.length).toBeGreaterThanOrEqual(2);
    expect(PLACEHOLDER_CLINIC.services.length).toBeGreaterThanOrEqual(3);
    expect(PLACEHOLDER_CLINIC.doctors.some((d) => d.linkedUserEmail === 'doctor@cos-demo.lb')).toBe(true);

    expect(PLACEHOLDER_PATIENTS.primary.email).toBe('patient@cos-demo.lb');
    expect(PLACEHOLDER_APPOINTMENTS.upcomingConfirmed.confirmationToken).toBeTruthy();
    expect(PLACEHOLDER_APPOINTMENTS.upcomingConfirmed.status).toBe('confirmed');
  });
});
