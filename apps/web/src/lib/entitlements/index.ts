import { getServiceClient } from '@/lib/supabase/service';

export type EntitlementErrorCode =
  | 'FEATURE_NOT_IN_PLAN'
  | 'PLAN_LIMIT_REACHED'
  | 'SUBSCRIPTION_EXPIRED'
  | 'CLINIC_SUSPENDED';

export class EntitlementError extends Error {
  code: EntitlementErrorCode;
  constructor(code: EntitlementErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export async function can(clinicId: string, feature: string): Promise<boolean> {
  const supabase = getServiceClient();
  
  // Get subscription
  const { data: sub } = await supabase
    .from('clinic_subscriptions')
    .select('*, plans(id)')
    .eq('clinic_id', clinicId)
    .maybeSingle();
  
  if (!sub) return false;
  if (sub.status === 'suspended') throw new EntitlementError('CLINIC_SUSPENDED', 'Clinic suspended');
  if (sub.status === 'expired' || sub.status === 'canceled') throw new EntitlementError('SUBSCRIPTION_EXPIRED', 'Subscription expired');
  
  // Check feature
  const { data: featureRow } = await supabase
    .from('plan_features')
    .select('enabled')
    .eq('plan_id', sub.plan_id)
    .eq('feature_key', feature)
    .maybeSingle();
  
  return featureRow?.enabled === true;
}

export async function checkLimit(clinicId: string, resource: string, increment: number = 1): Promise<boolean> {
  const supabase = getServiceClient();
  
  // Get subscription
  const { data: sub } = await supabase
    .from('clinic_subscriptions')
    .select('*')
    .eq('clinic_id', clinicId)
    .maybeSingle();
  
  if (!sub) throw new EntitlementError('SUBSCRIPTION_EXPIRED', 'No subscription');
  if (sub.status === 'suspended') throw new EntitlementError('CLINIC_SUSPENDED', 'Clinic suspended');
  if (sub.status === 'expired' || sub.status === 'canceled') throw new EntitlementError('SUBSCRIPTION_EXPIRED', 'Subscription expired');
  
  // Get limit
  const { data: limitRow } = await supabase
    .from('plan_limits')
    .select('limit_value')
    .eq('plan_id', sub.plan_id)
    .eq('resource_key', resource)
    .maybeSingle();
  
  if (!limitRow) return true; // no limit defined
  if (limitRow.limit_value === null) return true; // unlimited
  
  // Check current usage
  const periodStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];

  const { data: usage } = await supabase
    .from('clinic_usage_counters')
    .select('quantity')
    .eq('clinic_id', clinicId)
    .eq('resource_key', resource)
    .eq('period_start', periodStart)
    .maybeSingle();
  
  const current = usage?.quantity || 0;
  if (current + increment > limitRow.limit_value) {
    throw new EntitlementError('PLAN_LIMIT_REACHED', 'Plan limit reached');
  }
  
  return true;
}

export async function requireFeature(clinicId: string, feature: string) {
  const allowed = await can(clinicId, feature);
  if (!allowed) {
    throw new EntitlementError('FEATURE_NOT_IN_PLAN', 'Feature not available in your plan');
  }
}

export async function requireLimit(clinicId: string, resource: string, increment: number = 1) {
  await checkLimit(clinicId, resource, increment);
}
