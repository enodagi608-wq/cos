import type { UsageCounterType } from '@cos/shared';
import { getServiceClient } from '@/lib/supabase/service';
import { ensureSubscription } from './subscriptions';
import { planQuotaFor, checkQuota, resolvePlanLimitValue, type PlanLimitRow } from './quota';
import { incrementUsageService, getMonthlyUsage } from './usage';

/**
 * Hard quota enforcement on write paths.
 * - Reads active `clinic_subscriptions` + `plans` + `plan_limits` (00043+ schema) first
 *   and falls back seamlessly to legacy `subscriptions` + `subscription_plans`.
 * - Throws QuotaExceededError when the clinic subscription is inactive or headroom is exhausted.
 */

export class QuotaExceededError extends Error {
  constructor(
    public readonly counterType: UsageCounterType,
    public readonly limit: number | null,
    public readonly used: number,
  ) {
    super(`Quota exceeded for ${counterType}`);
    this.name = 'QuotaExceededError';
  }
}

async function countRows(
  counterType: 'doctors' | 'receptionists' | 'staff_users' | 'patients' | 'branches',
  clinicId: string,
): Promise<number> {
  const service = getServiceClient();
  switch (counterType) {
    case 'doctors': {
      const { count } = await service
        .from('doctors')
        .select('id', { count: 'exact', head: true })
        .eq('clinic_id', clinicId)
        .eq('status', 'active')
        .is('deleted_at', null);
      return count ?? 0;
    }
    case 'receptionists': {
      const { count } = await service
        .from('clinic_users')
        .select('id', { count: 'exact', head: true })
        .eq('clinic_id', clinicId)
        .eq('role', 'receptionist')
        .eq('status', 'active');
      return count ?? 0;
    }
    case 'staff_users': {
      const [{ count: activeUsers }, { count: pendingInvites }] = await Promise.all([
        service
          .from('clinic_users')
          .select('id', { count: 'exact', head: true })
          .eq('clinic_id', clinicId)
          .eq('status', 'active'),
        service
          .from('clinic_invitations')
          .select('id', { count: 'exact', head: true })
          .eq('clinic_id', clinicId)
          .eq('status', 'pending'),
      ]);
      return (activeUsers ?? 0) + (pendingInvites ?? 0);
    }
    case 'patients': {
      const { count } = await service
        .from('patients')
        .select('id', { count: 'exact', head: true })
        .eq('clinic_id', clinicId)
        .eq('status', 'active')
        .is('deleted_at', null);
      return count ?? 0;
    }
    case 'branches': {
      const { count } = await service
        .from('branches')
        .select('id', { count: 'exact', head: true })
        .eq('clinic_id', clinicId)
        .is('deleted_at', null);
      return count ?? 1;
    }
  }
}

async function countMonthlyAppointments(clinicId: string): Promise<number> {
  const service = getServiceClient();
  const periodStart = new Date();
  periodStart.setUTCDate(1);
  periodStart.setUTCHours(0, 0, 0, 0);

  const { count } = await service
    .from('appointments')
    .select('id', { count: 'exact', head: true })
    .eq('clinic_id', clinicId)
    .is('deleted_at', null)
    .gte('created_at', periodStart.toISOString());

  return count ?? 0;
}

async function resolveUsedCount(
  clinicId: string,
  counterType: UsageCounterType,
  matchedLimitKey: string | null,
): Promise<number> {
  if (
    counterType === 'doctors' ||
    counterType === 'receptionists' ||
    counterType === 'staff_users' ||
    counterType === 'patients' ||
    counterType === 'branches'
  ) {
    return countRows(counterType, clinicId);
  }

  const service = getServiceClient();
  const usage = await getMonthlyUsage(clinicId, service as never);

  if (counterType === 'appointments' || counterType === 'appointments_per_month') {
    const monthlyCounter = Math.max(
      usage.appointments ?? 0,
      usage.appointments_per_month ?? 0,
    );
    const dbCount = await countMonthlyAppointments(clinicId).catch(() => 0);
    return Math.max(monthlyCounter, dbCount);
  }

  if (matchedLimitKey === 'notifications_per_month') {
    return (
      (usage.whatsapp_messages ?? 0) +
      (usage.sms_messages ?? 0) +
      (usage.emails ?? 0)
    );
  }

  return usage[counterType] ?? 0;
}

interface ModernPlanSubscriptionRow {
  id: string;
  status: string;
  plan_id: string;
  plan?: {
    id: string;
    slug: string;
    name: string;
    plan_limits?: PlanLimitRow[];
  } | null;
}

/** Enforce the clinic's plan quota; throws QuotaExceededError when full or suspended. */
export async function enforceQuota(
  clinicId: string,
  counterType: UsageCounterType,
  requested = 1,
): Promise<{ limit: number | null; used: number }> {
  const service = getServiceClient();

  const { data: modernSub } = await service
    .from('clinic_subscriptions')
    .select('id, status, plan_id, plan:plans(id, slug, name, plan_limits(resource_key, limit_value))')
    .eq('clinic_id', clinicId)
    .maybeSingle();

  const typedModernSub = modernSub as unknown as ModernPlanSubscriptionRow | null;
  if (typedModernSub && typedModernSub.plan) {
    const inactiveStatuses = new Set(['canceled', 'cancelled', 'expired', 'suspended']);
    if (inactiveStatuses.has(typedModernSub.status)) {
      throw new QuotaExceededError(counterType, 0, requested);
    }

    const { limit, matchedKey } = resolvePlanLimitValue(
      typedModernSub.plan.plan_limits,
      typedModernSub.plan.slug,
      counterType,
    );
    const used = await resolveUsedCount(clinicId, counterType, matchedKey);
    const check = checkQuota(limit, used, requested);
    if (!check.allowed) {
      throw new QuotaExceededError(counterType, limit, used);
    }
    return { limit, used };
  }

  // Fallback to legacy subscription_plans / subscriptions tables
  const subscription = await ensureSubscription(clinicId);
  if (!subscription) throw new QuotaExceededError(counterType, 0, requested);

  const { data: plan } = await service
    .from('subscription_plans')
    .select('*')
    .eq('id', subscription.plan_id)
    .maybeSingle();
  if (!plan) throw new QuotaExceededError(counterType, null, 0);

  const planRow = plan as any;
  const used = await resolveUsedCount(clinicId, counterType, null);
  const limit = planQuotaFor(planRow, counterType);
  const check = checkQuota(limit, used, requested);
  if (!check.allowed) {
    throw new QuotaExceededError(counterType, limit, used);
  }
  return { limit, used };
}

/** Record usage after a successful write. Never throws to the caller. */
export async function trackUsage(
  clinicId: string,
  counterType: UsageCounterType,
  quantity = 1,
): Promise<void> {
  await incrementUsageService(clinicId, counterType, quantity);
}
