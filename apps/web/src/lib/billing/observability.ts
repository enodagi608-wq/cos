import type { PaymentProvider } from '@cos/shared';
import { BILLING_EVENT_TYPES } from '@cos/shared';
import { getServiceClient } from '@/lib/supabase/service';
import { createServerSupabaseClient } from '@/lib/supabase/server';

/**
 * Observability: billing events (immutable audit) + platform events.
 * Billing events are written with the service client so webhook flows
 * (which have no user session) are always recorded.
 */

export interface BillingEventInput {
  clinic_id?: string | null;
  subscription_id?: string | null;
  event_type: string;
  provider?: PaymentProvider;
  provider_event_id?: string | null;
  payload?: Record<string, unknown>;
  status?: 'received' | 'processed' | 'failed' | 'ignored';
  error_message?: string | null;
}

export async function logBillingEvent(input: BillingEventInput): Promise<void> {
  try {
    await getServiceClient().from('billing_events').insert({
      clinic_id: input.clinic_id ?? null,
      subscription_id: input.subscription_id ?? null,
      event_type: input.event_type,
      provider: input.provider ?? 'none',
      provider_event_id: input.provider_event_id ?? null,
      payload: input.payload ?? {},
      status: input.status ?? 'processed',
      error_message: input.error_message ?? null,
    });
  } catch (error) {
    console.error('Billing event write failed:', error);
  }
}

export interface PlatformEventInput {
  event_type: string;
  severity?: 'info' | 'warning' | 'error' | 'critical';
  payload?: Record<string, unknown>;
  clinic_id?: string | null;
  actor_id?: string | null;
}

export async function logPlatformEvent(input: PlatformEventInput): Promise<void> {
  try {
    const supabase = await createServerSupabaseClient();
    const { data: { user } } = await supabase.auth.getUser();
    const actor = input.actor_id ?? user?.id ?? null;

    await getServiceClient().from('platform_events').insert({
      event_type: input.event_type,
      severity: input.severity ?? 'info',
      payload: input.payload ?? {},
      clinic_id: input.clinic_id ?? null,
      actor_id: actor,
    });
  } catch (error) {
    console.error('Platform event write failed:', error);
  }
}

export { BILLING_EVENT_TYPES };
