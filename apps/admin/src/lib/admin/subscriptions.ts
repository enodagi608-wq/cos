import type { SupabaseClient } from '@supabase/supabase-js';

export type AdminSubscriptionAction =
  | { action: 'cancel'; subscriptionId: string; cancelReason: string }
  | { action: 'resume'; subscriptionId: string }
  | { action: 'pause'; subscriptionId: string; pauseReason: string; resumeAt?: string | null }
  | { action: 'change_plan'; subscriptionId: string; planId: string; billingInterval: 'monthly' | 'yearly' };

export const STAFF_ALLOWED_TRANSITIONS: Record<string, readonly string[]> = {
  trial: ['active', 'cancelled'],
  active: ['paused', 'cancelled', 'past_due'],
  past_due: ['active', 'suspended', 'cancelled'],
  suspended: ['active', 'cancelled'],
  paused: ['active', 'cancelled'],
  cancelled: ['active'],
  expired: ['active'],
};

export function canStaffTransition(from: string, to: string): boolean {
  return (STAFF_ALLOWED_TRANSITIONS[from] ?? []).includes(to);
}

async function logBillingEvent(
  supabase: SupabaseClient,
  event: {
    clinic_id: string;
    event_type: string;
    status: 'info' | 'success' | 'warning' | 'error';
    message: string;
    payload?: Record<string, unknown>;
  },
) {
  await supabase.from('billing_events').insert({
    clinic_id: event.clinic_id,
    event_type: event.event_type,
    message: event.message,
    status: event.status,
    payload: event.payload ?? {},
  });
}

export async function applySubscriptionAction(
  supabase: SupabaseClient,
  actorId: string,
  action: AdminSubscriptionAction,
): Promise<{ status: string; message: string }> {
  const { data: subscription, error: fetchError } = await supabase
    .from('subscriptions')
    .select('id, clinic_id, plan_id, status, next_payment_at')
    .eq('id', action.subscriptionId)
    .single();

  if (fetchError || !subscription) {
    return { status: 'error', message: 'Subscription not found' };
  }

  const now = new Date().toISOString();
  const update: Record<string, unknown> = { updated_at: now };
  let eventType: string;
  let eventStatus: 'info' | 'success' | 'warning' | 'error' = 'info';
  let message: string;

  switch (action.action) {
    case 'cancel': {
      if (!canStaffTransition(subscription.status, 'cancelled')) {
        return { status: 'error', message: `Cannot cancel from ${subscription.status}` };
      }
      update.status = 'cancelled';
      update.cancel_reason = action.cancelReason;
      update.cancelled_at = now;
      update.next_payment_at = null;
      eventType = 'subscription_cancelled';
      eventStatus = 'warning';
      message = `Subscription cancelled by platform staff (${action.cancelReason})`;
      break;
    }
    case 'resume': {
      if (!canStaffTransition(subscription.status, 'active')) {
        return { status: 'error', message: `Cannot resume from ${subscription.status}` };
      }
      update.status = 'active';
      update.paused_at = null;
      update.pause_reason = null;
      update.resume_at = null;
      update.cancelled_at = null;
      update.cancel_reason = null;
      eventType = 'subscription_resumed';
      eventStatus = 'success';
      message = 'Subscription reactivated by platform staff';
      break;
    }
    case 'pause': {
      if (!canStaffTransition(subscription.status, 'paused')) {
        return { status: 'error', message: `Cannot pause from ${subscription.status}` };
      }
      update.status = 'paused';
      update.paused_at = now;
      update.pause_reason = action.pauseReason;
      update.resume_at = action.resumeAt ?? null;
      eventType = 'subscription_paused';
      eventStatus = 'warning';
      message = `Subscription paused by platform staff: ${action.pauseReason}`;
      break;
    }
    case 'change_plan': {
      const { data: plan } = await supabase
        .from('subscription_plans')
        .select('code, name')
        .eq('id', action.planId)
        .single();
      if (!plan) return { status: 'error', message: 'Target plan not found' };

      update.plan_id = action.planId;
      update.billing_interval = action.billingInterval;
      eventType = 'plan_changed';
      eventStatus = 'success';
      message = `Plan changed by platform staff to ${plan.name}`;
      break;
    }
    default:
      return { status: 'error', message: 'Unknown action' };
  }

  const { error: updateError } = await supabase
    .from('subscriptions')
    .update(update)
    .eq('id', action.subscriptionId);

  if (updateError) return { status: 'error', message: 'Unable to update subscription right now' };

  await logBillingEvent(supabase, {
    clinic_id: subscription.clinic_id,
    event_type: eventType,
    status: eventStatus,
    message,
    payload: {
      actor_id: actorId,
      subscription_id: action.subscriptionId,
      ...(action.action === 'change_plan' ? { plan_id: action.planId } : {}),
      ...(action.action === 'cancel' ? { reason: action.cancelReason } : {}),
    },
  });

  return { status: 'success', message: 'Action applied' };
}
