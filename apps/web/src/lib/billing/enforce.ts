import type { UsageCounterType } from '@cos/shared';
import { getServiceClient } from '@/lib/supabase/service';
import { ensureSubscription } from './subscriptions';
import { planQuotaFor, checkQuota } from './quota';
import { incrementUsageService, getMonthlyUsage } from './usage';

/**
 * Hard quota enforcement on write paths.
 * - doctors / receptionists / patients: ground-truth row counts.
 * - everything else: monthly usage counters.
 * Throws QuotaExceededError when the clinic has no headroom.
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

async function countRows(counterType: 'doctors' | 'receptionists' | 'patients', clinicId: string): Promise<number> {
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
    case 'patients': {
      const { count } = await service
        .from('patients')
        .select('id', { count: 'exact', head: true })
        .eq('clinic_id', clinicId)
        .eq('status', 'active')
        .is('deleted_at', null);
      return count ?? 0;
    }
  }
}

/** Enforce the clinic's plan quota; throws QuotaExceededError when full. */
export async function enforceQuota(
  clinicId: string,
  counterType: UsageCounterType,
  requested = 1,
): Promise<{ limit: number | null; used: number }> {
  const subscription = await ensureSubscription(clinicId);
  if (!subscription) throw new QuotaExceededError(counterType, 0, requested);

  const service = getServiceClient();
  const { data: plan } = await service
    .from('subscription_plans')
    .select('*')
    .eq('id', subscription.plan_id)
    .maybeSingle();
  if (!plan) throw new QuotaExceededError(counterType, null, 0);

  const planRow = plan as {
    id: string;
    name: string;
    code: string;
    description: string | null;
    max_doctors: number | null;
    max_patients: number | null;
    price_monthly: number;
    price_yearly: number | null;
    features: Record<string, boolean>;
    is_active: boolean;
    sort_order: number;
    max_receptionists: number | null;
    max_services: number | null;
    max_branches: number | null;
    max_storage_mb: number | null;
    monthly_whatsapp: number | null;
    monthly_sms: number | null;
    monthly_emails: number | null;
    monthly_ai_credits: number | null;
    api_access: boolean;
    priority_support: boolean;
    is_public: boolean;
  };

  let used: number;
  if (counterType === 'doctors' || counterType === 'receptionists' || counterType === 'patients') {
    used = await countRows(counterType, clinicId);
  } else {
    const usage = await getMonthlyUsage(clinicId, service as never);
    used = usage[counterType] ?? 0;
  }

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
