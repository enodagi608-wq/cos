import { describe, expect, it } from 'vitest';
import {
  monthlyPlanPrice,
  computeMrr,
  buildRevenueSeries,
  isActiveStatus,
  isWithinDays,
  formatCurrency,
} from '@/lib/admin/metrics';

const plansById = new Map([
  ['starter', { price_monthly: 9, price_yearly: 90 }],
  ['pro', { price_monthly: 29, price_yearly: null }],
  ['business', { price_monthly: 79, price_yearly: 790 }],
]);

describe('admin metrics', () => {
  it('monthlyPlanPrice uses yearly/12 when yearly and interval yearly', () => {
    expect(monthlyPlanPrice({ price_monthly: 9, price_yearly: 90 }, 'monthly')).toBe(9);
    expect(monthlyPlanPrice({ price_monthly: 9, price_yearly: 90 }, 'yearly')).toBe(7.5);
    expect(monthlyPlanPrice({ price_monthly: 29, price_yearly: null }, 'yearly')).toBe(29);
  });

  it('computeMrr sums active + paused (still billing) statuses', () => {
    const subscriptions = [
      { plan_id: 'starter', status: 'active', billing_interval: 'monthly' as const },
      { plan_id: 'pro', status: 'active', billing_interval: 'monthly' as const },
      { plan_id: 'business', status: 'cancelled', billing_interval: 'monthly' as const },
      { plan_id: 'starter', status: 'paused', billing_interval: 'yearly' as const },
    ];
    const { mrr, arr, activeSubscriptions } = computeMrr(subscriptions, plansById);
    expect(mrr).toBe(45.5);
    expect(arr).toBe(546);
    expect(activeSubscriptions).toBe(3);
  });

  it('ignores subscriptions with unknown plans', () => {
    const { mrr, activeSubscriptions } = computeMrr(
      [{ plan_id: 'missing', status: 'active', billing_interval: 'monthly' as const }],
      plansById,
    );
    expect(mrr).toBe(0);
    expect(activeSubscriptions).toBe(0);
  });

  it('isActiveStatus covers paid statuses', () => {
    expect(isActiveStatus('active')).toBe(true);
    expect(isActiveStatus('past_due')).toBe(true);
    expect(isActiveStatus('paused')).toBe(true);
    expect(isActiveStatus('trial')).toBe(false);
    expect(isActiveStatus('cancelled')).toBe(false);
    expect(isActiveStatus('expired')).toBe(false);
  });

  it('buildRevenueSeries buckets by month and fills gaps', () => {
    const paid = [
      { paid_at: '2026-07-15T10:00:00Z', amount: 100 },
      { paid_at: '2026-07-20T10:00:00Z', amount: 50 },
      { paid_at: '2026-05-03T10:00:00Z', amount: 75 },
    ];
    const now = new Date('2026-08-15T00:00:00Z');
    const series = buildRevenueSeries(paid, 4, now);
    expect(series).toHaveLength(4);
    expect(series[3]).toMatchObject({ collected: 0 });
    expect(series[2]).toMatchObject({ collected: 150 });
    expect(series[1]).toMatchObject({ collected: 0 });
    expect(series[0]).toMatchObject({ collected: 75 });
  });

  it('isWithinDays only counts future dates in the window', () => {
    const now = new Date('2026-08-01T00:00:00Z');
    expect(isWithinDays('2026-08-03T00:00:00Z', 7, now)).toBe(true);
    expect(isWithinDays('2026-07-30T00:00:00Z', 7, now)).toBe(false);
    expect(isWithinDays(null, 7, now)).toBe(false);
  });

  it('formatCurrency renders USD', () => {
    expect(formatCurrency(1234.5)).toBe('$1,234.50');
  });
});
