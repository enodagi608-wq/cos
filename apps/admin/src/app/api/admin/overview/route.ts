import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/auth';
import { computeMrr, buildRevenueSeries, isWithinDays } from '@/lib/admin/metrics';

export async function GET() {
  try {
    const { supabase } = await requireAdmin();

    const [plansResult, subscriptionsResult, invoicesResult, eventsResult] = await Promise.all([
      supabase.from('subscription_plans').select('id, price_monthly, price_yearly'),
      supabase
        .from('subscriptions')
        .select('id, clinic_id, plan_id, status, billing_interval, cancelled_at, trial_ends_at, next_payment_at, created_at'),
      supabase
        .from('invoices')
        .select('id, amount, status, paid_at, created_at')
        .gte('created_at', new Date(Date.now() - 183 * 24 * 60 * 60 * 1000).toISOString()),
      supabase.from('platform_events').select('*').order('created_at', { ascending: false }).limit(10),
    ]);

    const plans = plansResult.data ?? [];
    const plansById = new Map(plans.map((p) => [p.id, p]));
    const subscriptions = subscriptionsResult.data ?? [];

    const { mrr, arr, activeSubscriptions } = computeMrr(subscriptions, plansById);

    const countByStatus = (statuses: string[]) =>
      subscriptions.filter((s) => statuses.includes(s.status)).length;

    const now = new Date();
    const churnedThisMonth = subscriptions.filter((s) => {
      if (!s.cancelled_at) return false;
      const d = new Date(s.cancelled_at);
      return d.getUTCFullYear() === now.getUTCFullYear() && d.getUTCMonth() === now.getUTCMonth();
    }).length;

    const paidInvoices = (invoicesResult.data ?? []).filter((i) => i.status === 'paid');
    const collectedThisMonth = buildRevenueSeries(paidInvoices, 1)[0]?.collected ?? 0;

    return NextResponse.json({
      counts: {
        clinics: new Set(subscriptions.map((s) => s.clinic_id)).size,
        active: activeSubscriptions,
        trial: countByStatus(['trial']),
        pastDue: countByStatus(['past_due', 'suspended']),
        cancelled: countByStatus(['cancelled', 'expired']),
        churnedThisMonth,
        renewalsNext7d: subscriptions.filter((s) => isWithinDays(s.next_payment_at, 7)).length,
        trialsEndingNext7d: subscriptions.filter(
          (s) => s.status === 'trial' && isWithinDays(s.trial_ends_at, 7),
        ).length,
      },
      revenue: {
        mrr,
        arr,
        collectedThisMonth: Math.round(collectedThisMonth * 100) / 100,
      },
      series: buildRevenueSeries(paidInvoices, 6),
      recentEvents: eventsResult.data ?? [],
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
