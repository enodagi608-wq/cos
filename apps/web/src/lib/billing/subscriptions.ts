import type { BillingInterval, PaymentProvider, SubscriptionStatus, SubscriptionWithPlan } from '@cos/shared';
import { getServiceClient } from '@/lib/supabase/service';
import { computePeriodDates, roundMoney } from './engine';
import { buildPlanItems, createInvoice, markInvoicePaid } from './invoices';
import { logBillingEvent } from './observability';
import { BILLING_EVENT_TYPES } from '@cos/shared';

/**
 * Subscription persistence operations (service client — RLS bypass by design,
 * every transition is logged to billing_events and audit_logs by callers).
 */

export interface SubscriptionRow {
  id: string;
  clinic_id: string;
  plan_id: string;
  status: SubscriptionStatus;
  trial_ends_at: string | null;
  current_period_start: string;
  current_period_end: string;
  cancelled_at: string | null;
  grace_period_end: string | null;
  provider: PaymentProvider;
  provider_customer_id: string | null;
  provider_subscription_id: string | null;
  billing_interval: BillingInterval;
  paused_at: string | null;
  pause_reason: string | null;
  resume_at: string | null;
  cancel_reason: string | null;
  last_payment_at: string | null;
  next_payment_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SubscriptionWithPlanRow extends SubscriptionRow {
  plan: { name: string; code: string; price_monthly: number; price_yearly: number | null; sort_order: number } | null;
}

export async function getSubscriptionByClinic(clinicId: string): Promise<SubscriptionWithPlanRow | null> {
  const { data } = await getServiceClient()
    .from('subscriptions')
    .select('*, plan:subscription_plans(name, code, price_monthly, price_yearly, sort_order)')
    .eq('clinic_id', clinicId)
    .is('deleted_at', null)
    .maybeSingle();
  return (data as SubscriptionWithPlanRow | null) ?? null;
}

export async function getPlanById(planId: string) {
  const { data } = await getServiceClient()
    .from('subscription_plans')
    .select('*')
    .eq('id', planId)
    .maybeSingle();
  return (data as (typeof data) | null) ?? null;
}

export async function listPublicPlans() {
  const { data, error } = await getServiceClient()
    .from('subscription_plans')
    .select('*')
    .eq('is_active', true)
    .eq('is_public', true)
    .order('sort_order', { ascending: true });
  if (error) throw error;
  return (data ?? []) as Array<Record<string, unknown>>;
}

/**
 * Ensure a clinic has a subscription (trial on the starter plan).
 * Creates one when missing — every clinic is billed or trial-based.
 */
export async function ensureSubscription(clinicId: string): Promise<SubscriptionWithPlanRow | null> {
  const existing = await getSubscriptionByClinic(clinicId);
  if (existing) return existing;

  const { data: plan } = await getServiceClient()
    .from('subscription_plans')
    .select('*')
    .eq('code', 'starter')
    .maybeSingle();
  if (!plan) return null;

  const now = new Date();
  const trialEnd = new Date(now);
  trialEnd.setUTCDate(trialEnd.getUTCDate() + 14);
  const period = computePeriodDates('monthly', now);

  const { data, error } = await getServiceClient()
    .from('subscriptions')
    .insert({
      clinic_id: clinicId,
      plan_id: plan.id,
      status: 'trial',
      trial_ends_at: trialEnd.toISOString(),
      current_period_start: period.start.toISOString(),
      current_period_end: period.end.toISOString(),
      billing_interval: 'monthly',
      provider: 'none',
    })
    .select('*, plan:subscription_plans(name, code, price_monthly, price_yearly, sort_order)')
    .single();

  if (error) throw error;
  await logBillingEvent({
    clinic_id: clinicId,
    subscription_id: (data as { id: string }).id,
    event_type: BILLING_EVENT_TYPES.SUBSCRIPTION_CREATED,
    payload: { status: 'trial', plan_code: plan.code, trial_ends_at: trialEnd.toISOString() },
  });
  return (data as SubscriptionWithPlanRow | null) ?? null;
}

export interface ChangePlanInput {
  clinicId: string;
  planId: string;
  interval?: BillingInterval;
  collectPayment?: boolean;
}

export interface ChangePlanResult {
  subscriptionId: string;
  planId: string;
  proration: { credit: number; proratedNew: number; netDue: number };
  invoiceId: string | null;
}

/**
 * Change a clinic's plan mid-period.
 * - Same/cheaper plan: immediate switch, no charge (credit carries forward).
 * - Upgrade: pro-rated charge, invoiced immediately (or marked paid when
 *   the provider already collected it during checkout).
 */
export async function changePlan(input: ChangePlanInput): Promise<ChangePlanResult> {
  const supabase = getServiceClient();
  const collectPayment = input.collectPayment ?? true;

  const [subscription, newPlan] = await Promise.all([
    getSubscriptionByClinic(input.clinicId),
    getPlanById(input.planId),
  ]);
  if (!subscription || !newPlan) throw new Error('Subscription or plan not found');

  const currentPlan = subscription.plan
    ? { name: subscription.plan.name, price_monthly: subscription.plan.price_monthly, price_yearly: subscription.plan.price_yearly }
    : { name: 'Starter', price_monthly: 0, price_yearly: null };

  const interval: BillingInterval = input.interval ?? subscription.billing_interval ?? 'monthly';
  const currentPrice = interval === 'yearly' ? (currentPlan.price_yearly ?? currentPlan.price_monthly * 12) : currentPlan.price_monthly;
  const newPrice = interval === 'yearly' ? (newPlan.price_yearly ?? newPlan.price_monthly * 12) : newPlan.price_monthly;

  const periodStart = new Date(subscription.current_period_start);
  const periodEnd = new Date(subscription.current_period_end);
  const totalDays = Math.max(1, (periodEnd.getTime() - periodStart.getTime()) / (24 * 60 * 60 * 1000));
  const remainingDays = Math.max(0, (periodEnd.getTime() - Date.now()) / (24 * 60 * 60 * 1000));
  const remainingFraction = Math.min(1, remainingDays / totalDays);

  const credit = roundMoney(currentPrice * remainingFraction);
  const proratedNew = roundMoney(newPrice * remainingFraction);
  const netDue = roundMoney(proratedNew - credit);

  const { data: updated, error } = await supabase
    .from('subscriptions')
    .update({ plan_id: input.planId, billing_interval: interval })
    .eq('id', subscription.id)
    .select('id')
    .single();
  if (error) throw error;

  let invoiceId: string | null = null;
  if (netDue > 0 && collectPayment) {
    const periodStartDate = new Date(periodStart);
    const periodEndDate = new Date(periodEnd);
    const items = buildPlanItems(newPlan, interval, periodStartDate, periodEndDate, proratedNew);
    const created = await createInvoice({
      clinic_id: input.clinicId,
      subscription_id: subscription.id,
      plan_id: input.planId,
      interval,
      items,
      note: `Plan change proration (${currentPlan.name} -> ${newPlan.name})`,
    });
    invoiceId = created.id;
    if (newPrice === 0 || subscription.provider === 'none') {
      await markInvoicePaid(created.id, { paid_via: 'credit', payment_method: 'proration' });
    }
  }

  await logBillingEvent({
    clinic_id: input.clinicId,
    subscription_id: subscription.id,
    event_type: BILLING_EVENT_TYPES.PLAN_CHANGED,
    payload: { from_plan: currentPlan.name, to_plan: newPlan.name, credit, prorated_new: proratedNew, net_due: netDue, invoice_id: invoiceId },
  });

  return { subscriptionId: (updated as { id: string }).id, planId: input.planId, proration: { credit, proratedNew, netDue }, invoiceId };
}

export interface CancelSubscriptionInput {
  clinicId: string;
  reason: string;
  /** When true the subscription runs until the period end, then cancels. */
  atPeriodEnd?: boolean;
}

export async function cancelSubscription(input: CancelSubscriptionInput): Promise<void> {
  const subscription = await getSubscriptionByClinic(input.clinicId);
  if (!subscription) throw new Error('No subscription found');

  const updates: Partial<Record<string, unknown>> = {
    cancel_reason: input.reason,
    cancelled_at: new Date().toISOString(),
  };
  if (!input.atPeriodEnd) {
    updates.status = 'cancelled';
  }

  const { error } = await getServiceClient().from('subscriptions').update(updates).eq('id', subscription.id);
  if (error) throw error;

  await logBillingEvent({
    clinic_id: input.clinicId,
    subscription_id: subscription.id,
    event_type: BILLING_EVENT_TYPES.SUBSCRIPTION_CANCELLED,
    payload: { reason: input.reason, at_period_end: input.atPeriodEnd ?? false },
  });
}

export async function resumeSubscription(clinicId: string): Promise<void> {
  const subscription = await getSubscriptionByClinic(clinicId);
  if (!subscription) throw new Error('No subscription found');

  const { error } = await getServiceClient()
    .from('subscriptions')
    .update({ status: 'active', paused_at: null, pause_reason: null, resume_at: null })
    .eq('id', subscription.id);
  if (error) throw error;

  await logBillingEvent({
    clinic_id: clinicId,
    subscription_id: subscription.id,
    event_type: BILLING_EVENT_TYPES.SUBSCRIPTION_RESUMED,
  });
}

export interface PauseSubscriptionInput {
  clinicId: string;
  reason: string;
  resumeAt?: string | null;
}

export async function pauseSubscription(input: PauseSubscriptionInput): Promise<void> {
  const subscription = await getSubscriptionByClinic(input.clinicId);
  if (!subscription) throw new Error('No subscription found');

  const { error } = await getServiceClient()
    .from('subscriptions')
    .update({
      status: 'paused',
      pause_reason: input.reason,
      paused_at: new Date().toISOString(),
      resume_at: input.resumeAt ?? null,
    })
    .eq('id', subscription.id);
  if (error) throw error;

  await logBillingEvent({
    clinic_id: input.clinicId,
    subscription_id: subscription.id,
    event_type: BILLING_EVENT_TYPES.SUBSCRIPTION_PAUSED,
    payload: { reason: input.reason, resume_at: input.resumeAt },
  });
}

export async function transitionSubscription(
  clinicId: string,
  toStatus: SubscriptionStatus,
  payload: Record<string, unknown> = {},
): Promise<void> {
  const subscription = await getSubscriptionByClinic(clinicId);
  if (!subscription) throw new Error('No subscription found');

  const { error } = await getServiceClient()
    .from('subscriptions')
    .update({ status: toStatus })
    .eq('id', subscription.id);
  if (error) throw error;

  await logBillingEvent({
    clinic_id: clinicId,
    subscription_id: subscription.id,
    event_type: `subscription.status.${toStatus}`,
    payload,
  });
}

export type { SubscriptionWithPlan };
