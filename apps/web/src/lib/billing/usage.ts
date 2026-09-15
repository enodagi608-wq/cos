import type { UsageCounterType } from '@cos/shared';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getServiceClient } from '@/lib/supabase/service';

/**
 * Usage counter helpers. Reads go through the user-scoped client (RLS-scoped to
 * the clinic); increments use the SECURITY DEFINER RPC so counters stay accurate
 * even when invoked from webhook/service contexts.
 */

export async function incrementUsage(
  clinicId: string,
  counterType: UsageCounterType,
  quantity = 1,
): Promise<void> {
  if (quantity <= 0) return;
  try {
    const supabase = await createServerSupabaseClient();
    await supabase.rpc('increment_usage_counter', {
      p_clinic_id: clinicId,
      p_counter_type: counterType,
      p_quantity: quantity,
    });
  } catch (error) {
    console.error(`Usage counter increment failed (${counterType}):`, error);
  }
}

/** Increment using the service client (callable from webhooks / admin flows). */
export async function incrementUsageService(
  clinicId: string,
  counterType: UsageCounterType,
  quantity = 1,
): Promise<void> {
  if (quantity <= 0) return;
  try {
    await getServiceClient().rpc('increment_usage_counter', {
      p_clinic_id: clinicId,
      p_counter_type: counterType,
      p_quantity: quantity,
    });
  } catch (error) {
    console.error(`Usage counter increment (service) failed (${counterType}):`, error);
  }
}

export interface UsageRow {
  counter_type: UsageCounterType;
  quantity: number;
}

/** Current billing-period usage for a clinic, keyed by counter type. */
export async function getMonthlyUsage(
  clinicId: string,
  supabase?: Awaited<ReturnType<typeof createServerSupabaseClient>>,
): Promise<Partial<Record<UsageCounterType, number>>> {
  const client = supabase ?? (await createServerSupabaseClient());
  const periodStart = new Date();
  periodStart.setUTCDate(1);
  periodStart.setUTCHours(0, 0, 0, 0);

  const { data, error } = await client
    .from('usage_counters')
    .select('counter_type, quantity')
    .eq('clinic_id', clinicId)
    .gte('period_start', periodStart.toISOString().slice(0, 10));

  if (error) {
    console.error('Usage read failed:', error);
    return {};
  }

  const result: Partial<Record<UsageCounterType, number>> = {};
  for (const row of (data ?? []) as UsageRow[]) {
    result[row.counter_type] = (result[row.counter_type] ?? 0) + row.quantity;
  }
  return result;
}
