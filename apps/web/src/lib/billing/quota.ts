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
  sms_messages: 'monthly_sms',
  emails: 'monthly_emails',
  ai_credits: 'monthly_ai_credits',
  appointments_per_month: 'max_appointments_per_month' as keyof SubscriptionPlan,
  branches: 'max_branches',
  custom_roles: 'max_custom_roles' as keyof SubscriptionPlan,
  api_requests: 'max_api_calls' as keyof SubscriptionPlan,
};

/** Storage quota is stored in MB but usage counters track bytes. */
const MB = 1024 * 1024;

export interface PlanLimitRow {
  resource_key: string;
  limit_value: number | null;
}

const COUNTER_TO_LIMIT_KEYS: Record<UsageCounterType, string[]> = {
  doctors: ['doctors'],
  receptionists: ['receptionists', 'staff_users'],
  staff_users: ['staff_users'],
  patients: ['patients'],
  appointments: ['appointments_per_month', 'appointments'],
  appointments_per_month: ['appointments_per_month', 'appointments'],
  storage_bytes: ['storage_mb'],
  whatsapp_messages: ['whatsapp_messages', 'notifications_per_month'],
  sms_messages: ['sms_messages', 'notifications_per_month'],
  emails: ['emails', 'notifications_per_month'],
  api_requests: ['api_requests'],
  ai_credits: ['ai_credits'],
  branches: ['branches'],
  custom_roles: ['custom_roles'],
};

/**
 * Resolve quota from Admin-configured `plan_limits` rows (00043+),
 * falling back to `DEFAULT_PLAN_QUOTAS` by plan slug when no explicit row exists.
 */
export function resolvePlanLimitValue(
  limits: PlanLimitRow[] | null | undefined,
  planSlug: string,
  counterType: UsageCounterType,
): { limit: number | null; matchedKey: string | null } {
  const keys = COUNTER_TO_LIMIT_KEYS[counterType] ?? [counterType];
  if (Array.isArray(limits) && limits.length > 0) {
    for (const key of keys) {
      const found = limits.find((row) => row.resource_key === key);
      if (found) {
        if (key === 'storage_mb' && typeof found.limit_value === 'number') {
          return { limit: found.limit_value * MB, matchedKey: key };
        }
        return { limit: found.limit_value, matchedKey: key };
      }
    }
  }

  const normalizedSlug = planSlug.toLowerCase();
  const fallback = DEFAULT_PLAN_QUOTAS[normalizedSlug]?.[counterType];
  if (fallback !== undefined) {
    return { limit: fallback, matchedKey: null };
  }

  return { limit: null, matchedKey: null };
}

/**
 * Resolve the numeric limit for a counter type on a legacy plan row.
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
