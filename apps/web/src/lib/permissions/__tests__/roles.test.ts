import { describe, it, expect } from 'vitest';
import { hasPermission } from '../roles';

describe('Role permissions', () => {
  it('super_admin can manage everything', () => {
    expect(hasPermission('super_admin', 'manage', 'appointment')).toBe(true);
    expect(hasPermission('super_admin', 'manage', 'patient')).toBe(true);
    expect(hasPermission('super_admin', 'manage', 'doctor')).toBe(true);
    expect(hasPermission('super_admin', 'manage', 'clinic')).toBe(true);
    expect(hasPermission('super_admin', 'manage', 'financial')).toBe(true);
  });

  it('receptionist cannot manage doctors', () => {
    expect(hasPermission('receptionist', 'manage', 'doctor')).toBe(false);
  });

  it('doctor cannot manage financials', () => {
    expect(hasPermission('doctor', 'manage', 'financial')).toBe(false);
  });

  it('nurse has limited permissions', () => {
    expect(hasPermission('nurse', 'view', 'appointment')).toBe(true);
    expect(hasPermission('nurse', 'manage', 'doctor')).toBe(false);
  });

  it('owner has full clinic permissions', () => {
    expect(hasPermission('owner', 'manage', 'doctor')).toBe(true);
    expect(hasPermission('owner', 'manage', 'service')).toBe(true);
    expect(hasPermission('owner', 'manage', 'patient')).toBe(true);
    expect(hasPermission('owner', 'manage', 'clinic')).toBe(true);
  });

  it('manager has operational permissions', () => {
    expect(hasPermission('manager', 'manage', 'doctor')).toBe(true);
    expect(hasPermission('manager', 'manage', 'service')).toBe(true);
    expect(hasPermission('manager', 'manage', 'appointment')).toBe(true);
    expect(hasPermission('manager', 'manage', 'patient')).toBe(true);
  });
});

describe('hasPermission edge cases', () => {
  it('returns false for unknown role', () => {
    expect(hasPermission('unknown' as never, 'manage', 'patient')).toBe(false);
  });

  it('returns false for unknown action', () => {
    expect(hasPermission('owner', 'unknown' as never, 'patient')).toBe(false);
  });

  it('returns false for unknown resource', () => {
    expect(hasPermission('owner', 'manage', 'unknown' as never)).toBe(false);
  });
});
