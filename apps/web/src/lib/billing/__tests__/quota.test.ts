import { describe, expect, it } from 'vitest';
import type { SubscriptionPlan } from '@cos/shared';
import { checkQuota, canAdd, planQuotaFor, buildUsageMeters } from '../quota';

const MB = 1024 * 1024;

function plan(overrides: Partial<SubscriptionPlan>): SubscriptionPlan {
  return {
    id: 'p1',
    name: 'Starter',
    code: 'starter',
    description: null,
    max_doctors: 3,
    max_patients: 100,
    max_receptionists: 2,
    max_services: 20,
    max_branches: 1,
    max_storage_mb: 500,
    monthly_whatsapp: 500,
    monthly_sms: 1000,
    monthly_emails: 5000,
    monthly_ai_credits: 50,
    price_monthly: 9,
    price_yearly: null,
    features: {},
    api_access: false,
    priority_support: false,
    is_active: true,
    is_public: true,
    sort_order: 1,
    ...overrides,
  };
}

describe('billing quota', () => {
  it('checkQuota enforces limits and remaining counts', () => {
    expect(checkQuota(10, 4, 3)).toMatchObject({ allowed: true, remaining: 6 });
    expect(checkQuota(10, 8, 3)).toMatchObject({ allowed: false, remaining: 2 });
    expect(checkQuota(null, 999, 5)).toMatchObject({ allowed: true, remaining: null });
  });

  it('planQuotaFor resolves plan columns and storage conversion', () => {
    expect(planQuotaFor(plan({}), 'doctors')).toBe(3);
    expect(planQuotaFor(plan({}), 'storage_bytes')).toBe(500 * MB);
    expect(planQuotaFor(plan({}), 'whatsapp_messages')).toBe(500);
  });

  it('planQuotaFor is null when the plan has no explicit quota and no default fallback', () => {
    const unlimited = plan({ code: 'custom', max_doctors: null, monthly_whatsapp: null, max_storage_mb: null, monthly_ai_credits: null });
    expect(planQuotaFor(unlimited, 'doctors')).toBeNull();
    expect(planQuotaFor(unlimited, 'storage_bytes')).toBeNull();
    expect(planQuotaFor(unlimited, 'ai_credits')).toBeNull();
  });

  it('planQuotaFor falls back to per-code default quotas for legacy plans', () => {
    const legacy = plan({ code: 'starter', max_doctors: null, monthly_whatsapp: null, max_storage_mb: null });
    expect(planQuotaFor(legacy, 'doctors')).toBe(1);
    expect(planQuotaFor(legacy, 'whatsapp_messages')).toBe(0);
  });

  it('canAdd combines limit and usage', () => {
    expect(canAdd(plan({}), 'doctors', 2, 1)).toBe(true);
    expect(canAdd(plan({}), 'doctors', 3, 1)).toBe(false);
    expect(canAdd(plan({ code: 'custom', max_doctors: null }), 'doctors', 50, 1)).toBe(true);
  });

  it('buildUsageMeters computes percent and remaining', () => {
    const meters = buildUsageMeters(plan({}), {
      doctors: 1,
      patients: 100,
    });
    const doctors = meters.find((m) => m.counterType === 'doctors')!;
    const patients = meters.find((m) => m.counterType === 'patients')!;
    const appointments = meters.find((m) => m.counterType === 'appointments')!;

    expect(doctors).toMatchObject({ limit: 3, used: 1, remaining: 2, percent: 33 });
    expect(patients).toMatchObject({ limit: 100, used: 100, remaining: 0, allowed: true });
    expect(appointments).toMatchObject({ limit: null, percent: null });
  });
});
