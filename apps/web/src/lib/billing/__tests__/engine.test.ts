import { describe, expect, it } from 'vitest';
import {
  canTransition,
  assertValidTransition,
  computePeriodDates,
  daysBetween,
  remainingPeriodFraction,
  computeProration,
  roundMoney,
  resolveSubscriptionStatus,
  previewRenewal,
  isValidCancelReason,
} from '../engine';

describe('billing engine: transitions', () => {
  it('allows documented transitions and rejects invalid ones', () => {
    expect(canTransition('trial', 'active')).toBe(true);
    expect(canTransition('active', 'past_due')).toBe(true);
    expect(canTransition('past_due', 'suspended')).toBe(true);
    expect(canTransition('suspended', 'active')).toBe(true);
    expect(canTransition('cancelled', 'active')).toBe(true);
    expect(canTransition('active', 'trial')).toBe(false);
    expect(canTransition('trial', 'grace_period')).toBe(false);
    expect(canTransition('expired', 'paused')).toBe(false);
  });

  it('assertValidTransition throws for invalid transitions', () => {
    expect(() => assertValidTransition('active', 'trial')).toThrow(/Invalid subscription transition/);
    expect(() => assertValidTransition('active', 'active')).not.toThrow();
  });
});

describe('billing engine: periods and proration', () => {
  it('computes monthly period dates', () => {
    const { start, end } = computePeriodDates('monthly', new Date('2026-01-15T00:00:00Z'));
    expect(start.toISOString()).toBe('2026-01-15T00:00:00.000Z');
    expect(end.toISOString()).toBe('2026-02-15T00:00:00.000Z');
  });

  it('computes yearly period dates', () => {
    const { end } = computePeriodDates('yearly', new Date('2026-03-01T00:00:00Z'));
    expect(end.toISOString()).toBe('2027-03-01T00:00:00.000Z');
  });

  it('handles month-end rollover for monthly periods', () => {
    const { end } = computePeriodDates('monthly', new Date('2026-01-31T00:00:00Z'));
    expect(end.toISOString()).toBe('2026-02-28T00:00:00.000Z');
  });

  it('daysBetween counts whole days', () => {
    expect(daysBetween(new Date('2026-01-01T00:00:00Z'), new Date('2026-01-08T00:00:00Z'))).toBe(7);
    expect(daysBetween(new Date('2026-01-08T00:00:00Z'), new Date('2026-01-01T00:00:00Z'))).toBe(0);
  });

  it('remainingPeriodFraction is bounded 0..1', () => {
    const start = new Date('2026-01-01T00:00:00Z');
    const end = new Date('2026-02-01T00:00:00Z');
    expect(remainingPeriodFraction(start, end, new Date('2026-01-01T00:00:00Z'))).toBe(1);
    expect(remainingPeriodFraction(start, end, new Date('2026-02-01T00:00:00Z'))).toBe(0);
    const half = remainingPeriodFraction(start, end, new Date('2026-01-16T00:00:00Z'));
    expect(half).toBeGreaterThan(0.4);
    expect(half).toBeLessThan(0.6);
  });

  it('computeProration yields credit, prorated new price and net due', () => {
    const { credit, proratedNew, netDue } = computeProration(29, 79, 0.5);
    expect(credit).toBe(14.5);
    expect(proratedNew).toBe(39.5);
    expect(netDue).toBe(25);
  });

  it('net due is negative (credit carried forward) when downgrading', () => {
    const { netDue } = computeProration(79, 29, 0.5);
    expect(netDue).toBe(-25);
  });

  it('roundMoney handles floating point', () => {
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
    expect(roundMoney(10.005)).toBe(10.01);
  });
});

describe('billing engine: status resolution', () => {
  it('expires trials to past_due', () => {
    const now = new Date('2026-02-01T00:00:00Z');
    const status = resolveSubscriptionStatus({
      status: 'trial',
      now,
      trialEndsAt: new Date('2026-01-15T00:00:00Z'),
      periodEnd: new Date('2026-02-15T00:00:00Z'),
    });
    expect(status).toBe('past_due');
  });

  it('keeps active until period end, then past_due', () => {
    const now = new Date('2026-02-01T00:00:00Z');
    expect(
      resolveSubscriptionStatus({ status: 'active', now, periodEnd: new Date('2026-02-15T00:00:00Z') }),
    ).toBe('active');
    expect(
      resolveSubscriptionStatus({ status: 'active', now, periodEnd: new Date('2026-01-15T00:00:00Z') }),
    ).toBe('past_due');
  });

  it('moves past_due to grace_period, then suspended', () => {
    const now = new Date('2026-02-01T00:00:00Z');
    expect(
      resolveSubscriptionStatus({
        status: 'past_due',
        now,
        periodEnd: new Date('2026-01-15T00:00:00Z'),
        gracePeriodEnd: new Date('2026-02-10T00:00:00Z'),
      }),
    ).toBe('grace_period');
    expect(
      resolveSubscriptionStatus({
        status: 'past_due',
        now,
        periodEnd: new Date('2026-01-15T00:00:00Z'),
        gracePeriodEnd: new Date('2026-01-20T00:00:00Z'),
      }),
    ).toBe('suspended');
  });

  it('auto-resumes paused subscriptions when resume_at passes', () => {
    const now = new Date('2026-02-05T00:00:00Z');
    expect(
      resolveSubscriptionStatus({
        status: 'paused',
        now,
        periodEnd: new Date('2026-03-01T00:00:00Z'),
        resumeAt: new Date('2026-02-01T00:00:00Z'),
      }),
    ).toBe('active');
    expect(
      resolveSubscriptionStatus({
        status: 'paused',
        now,
        periodEnd: new Date('2026-03-01T00:00:00Z'),
        resumeAt: new Date('2026-02-10T00:00:00Z'),
      }),
    ).toBe('paused');
  });

  it('treats cancelled/expired/suspended as terminal', () => {
    const params = { now: new Date(), periodEnd: new Date('2099-01-01T00:00:00Z') };
    expect(resolveSubscriptionStatus({ ...params, status: 'cancelled' })).toBe('cancelled');
    expect(resolveSubscriptionStatus({ ...params, status: 'expired' })).toBe('expired');
    expect(resolveSubscriptionStatus({ ...params, status: 'suspended' })).toBe('suspended');
  });
});

describe('billing engine: renewal preview', () => {
  it('previews the next renewal and its price', () => {
    const periodEnd = new Date('2026-08-15T00:00:00Z');
    const preview = previewRenewal({
      interval: 'monthly',
      monthlyPrice: 29,
      yearlyPrice: 290,
      periodEnd,
      now: new Date('2026-08-01T00:00:00Z'),
    });
    expect(preview.daysUntilRenewal).toBe(14);
    expect(preview.amountDue).toBe(29);
    expect(preview.nextPeriodStart.toISOString()).toBe('2026-08-15T00:00:00.000Z');
    expect(preview.nextPeriodEnd.toISOString()).toBe('2026-09-15T00:00:00.000Z');
  });

  it('uses yearly price when interval is yearly', () => {
    const preview = previewRenewal({
      interval: 'yearly',
      monthlyPrice: 9,
      yearlyPrice: 90,
      periodEnd: new Date('2026-08-15T00:00:00Z'),
      now: new Date('2026-08-01T00:00:00Z'),
    });
    expect(preview.amountDue).toBe(90);
    expect(preview.nextPeriodEnd.toISOString()).toBe('2027-08-15T00:00:00.000Z');
  });
});

describe('billing engine: cancel reasons', () => {
  it('validates standard cancel reasons', () => {
    expect(isValidCancelReason('too_expensive')).toBe(true);
    expect(isValidCancelReason('other')).toBe(true);
    expect(isValidCancelReason('nonsense')).toBe(false);
  });
});
