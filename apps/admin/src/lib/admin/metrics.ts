import type { SubscriptionPlan } from '@cos/shared';

const ACTIVE_STATUSES: ReadonlyArray<string> = ['active', 'past_due', 'paused'];

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function isActiveStatus(status: string): boolean {
  return ACTIVE_STATUSES.includes(status);
}

export function monthlyPlanPrice(
  plan: Pick<SubscriptionPlan, 'price_monthly' | 'price_yearly'>,
  interval: 'monthly' | 'yearly',
): number {
  if (interval === 'yearly' && plan.price_yearly != null) {
    return plan.price_yearly / 12;
  }
  return plan.price_monthly;
}

export function computeMrr(
  subscriptions: ReadonlyArray<{
    status: string;
    billing_interval: 'monthly' | 'yearly';
    plan_id: string;
  }>,
  plansById: ReadonlyMap<string, Pick<SubscriptionPlan, 'price_monthly' | 'price_yearly'>>,
): { mrr: number; arr: number; activeSubscriptions: number } {
  let mrr = 0;
  let activeSubscriptions = 0;

  for (const subscription of subscriptions) {
    if (!isActiveStatus(subscription.status)) continue;
    const plan = plansById.get(subscription.plan_id);
    if (!plan) continue;
    mrr += monthlyPlanPrice(plan, subscription.billing_interval);
    activeSubscriptions += 1;
  }

  return { mrr: Math.round(mrr * 100) / 100, arr: Math.round(mrr * 12 * 100) / 100, activeSubscriptions };
}

export interface MonthlyRevenuePoint {
  month: string;
  label: string;
  collected: number;
}

export function buildRevenueSeries(
  paidInvoices: ReadonlyArray<{ paid_at: string | null; amount: number }>,
  monthsBack: number,
  now: Date = new Date(),
): MonthlyRevenuePoint[] {
  const buckets = new Map<string, MonthlyRevenuePoint>();
  for (let i = monthsBack - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    buckets.set(key, {
      month: key,
      label: d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }),
      collected: 0,
    });
  }

  for (const invoice of paidInvoices) {
    if (!invoice.paid_at) continue;
    const d = new Date(invoice.paid_at);
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const bucket = buckets.get(key);
    if (bucket) bucket.collected += invoice.amount;
  }

  return [...buckets.values()];
}

export function isWithinDays(iso: string | null, days: number, now = new Date()): boolean {
  if (!iso) return false;
  const target = new Date(iso).getTime();
  return target >= now.getTime() && target <= now.getTime() + days * 24 * 60 * 60 * 1000;
}
