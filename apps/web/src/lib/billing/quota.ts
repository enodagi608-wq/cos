import type { SubscriptionPlan, UsageCounterType } from '@cos/shared';
import { DEFAULT_PLAN_QUOTAS } from '@cos/shared';

/**
 * Plan quota resolution + enforcement. Pure functions — unit-testable.
 */

const COUNTER_TO_PLAN_COLUMN: Partial<Record<UsageCounterType, keyof SubscriptionPlan>> = {
  doctors: 'max_doctors',
  receptionists: 'max_receptionists',
  staff_users: 'max_staff_users' as keyof SubscriptionPlan,
  patients: 'max_patients',
  whatsapp_messages: 'monthly_whatsapp',
  sms_messages: 'max_sms_per_month' as keyof SubscriptionPlan,
  emails: 'monthly_emails',
  ai_credits: 'monthly_ai_credits',
  appointments_per_month: 'max_appointments_per_month' as keyof SubscriptionPlan,
  branches: 'max_branches',
  custom_roles: 'max_custom_roles' as keyof SubscriptionPlan,
  api_requests: 'max_api_calls' as keyof SubscriptionPlan,
};

/** Storage quota is stored in MB but usage counters track bytes. */
const MB = 1024 * 1024;

/**
 * Resolve the numeric limit for a counter type on a plan.
 * Prefers explicit plan columns, falls back to DEFAULT_PLAN_QUOTAS.
 * NULL = unlimited.
 */
export function planQuotaFor(plan: SubscriptionPlan, counterType: UsageCounterType): number | null {
  const column = COUNTER_TO_PLAN_COLUMN[counterType];
  if (column) {
    const raw = plan[column];
    if (typeof raw === 'number') return raw;
  }

  if (counterType === 'storage_bytes' && typeof plan.max_storage_mb === 'number') {
    return plan.max_storage_mb * MB;
  }

  const fallback = DEFAULT_PLAN_QUOTAS[plan.code]?.[counterType];
  if (fallback !== undefined) return fallback;

  return null;
}

export interface QuotaCheck {
  allowed: boolean;
  limit: number | null;
  used: number;
  remaining: number | null;
  requested: number;
}

/**
 * Check whether `requested` more units fit within the limit given `used` already consumed.
 * limit === null means unlimited.
 */
export function checkQuota(
  limit: number | null,
  used: number,
  requested = 1,
): QuotaCheck {
  if (limit === null) {
    return { allowed: true, limit, used, remaining: null, requested };
  }
  const remaining = Math.max(0, limit - used);
  return {
    allowed: used + requested <= limit,
    limit,
    used,
    remaining,
    requested,
  };
}

/** Convenience: whether the clinic may add more of `counterType`. */
export function canAdd(
  plan: SubscriptionPlan,
  counterType: UsageCounterType,
  used: number,
  requested = 1,
): boolean {
  return checkQuota(planQuotaFor(plan, counterType), used, requested).allowed;
}

export interface UsageMeter {
  counterType: UsageCounterType;
  limit: number | null;
  used: number;
  remaining: number | null;
  percent: number | null;
  allowed: boolean;
}

/** Build UI usage meters (used vs quota) for a plan. */
export function buildUsageMeters(
  plan: SubscriptionPlan,
  usage: Partial<Record<UsageCounterType, number>>,
): UsageMeter[] {
  const counterTypes: UsageCounterType[] = [
    'doctors',
    'receptionists',
    'patients',
    'appointments',
    'storage_bytes',
    'whatsapp_messages',
    'sms_messages',
    'emails',
    'api_requests',
    'ai_credits',
  ];

  return counterTypes.map((counterType) => {
    const limit = planQuotaFor(plan, counterType);
    const used = usage[counterType] ?? 0;
    const check = checkQuota(limit, used, 0);
    return {
      counterType,
      limit,
      used,
      remaining: check.remaining,
      percent: limit === null ? null : Math.min(100, Math.round((used / limit) * 100)),
      allowed: check.allowed,
    };
  });
}
