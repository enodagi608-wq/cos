import type { BillingInterval, SubscriptionStatus } from '@cos/shared';

/**
 * Pure subscription lifecycle math. No I/O — fully unit-testable.
 */

export const SUBSCRIPTION_STATUSES: SubscriptionStatus[] = [
  'trial',
  'active',
  'past_due',
  'grace_period',
  'suspended',
  'paused',
  'cancelled',
  'expired',
];

export const ACTIVE_STATUSES: SubscriptionStatus[] = ['trial', 'active', 'past_due', 'grace_period', 'paused'];

/**
 * Allowed lifecycle transitions. A transition not present in this map is invalid.
 * The provider webhook path and the manual admin path must both route through here.
 */
export const ALLOWED_TRANSITIONS: Record<SubscriptionStatus, SubscriptionStatus[]> = {
  trial: ['active', 'past_due', 'cancelled', 'expired', 'paused'],
  active: ['past_due', 'cancelled', 'expired', 'paused', 'active'],
  past_due: ['active', 'grace_period', 'suspended', 'cancelled', 'expired'],
  grace_period: ['active', 'suspended', 'cancelled', 'expired'],
  suspended: ['active', 'cancelled', 'expired'],
  paused: ['active', 'cancelled', 'expired'],
  cancelled: ['active', 'expired'],
  expired: ['active'],
};

export function canTransition(from: SubscriptionStatus, to: SubscriptionStatus): boolean {
  if (from === to) return true;
  return (ALLOWED_TRANSITIONS[from] ?? []).includes(to);
}

export function assertValidTransition(
  from: SubscriptionStatus,
  to: SubscriptionStatus,
): void {
  if (!canTransition(from, to)) {
    throw new Error(`Invalid subscription transition: ${from} -> ${to}`);
  }
}

export interface PeriodResolution {
  start: Date;
  end: Date;
}

/** Compute billing period dates for a given interval (calendar-aware). */
export function computePeriodDates(
  interval: BillingInterval,
  from: Date = new Date(),
): PeriodResolution {
  const start = new Date(from);
  const end = new Date(from);
  if (interval === 'monthly') {
    const monthIndex = end.getUTCMonth() + 1;
    end.setUTCFullYear(end.getUTCFullYear() + Math.floor(monthIndex / 12), monthIndex % 12, 1);
    const lastDayOfTargetMonth = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
    end.setUTCDate(Math.min(start.getUTCDate(), lastDayOfTargetMonth));
  } else {
    end.setUTCFullYear(end.getUTCFullYear() + 1);
  }
  return { start, end };
}

export function daysBetween(start: Date, end: Date): number {
  const ms = end.getTime() - start.getTime();
  return Math.max(0, Math.ceil(ms / (24 * 60 * 60 * 1000)));
}

/** Fraction of the current period remaining (0..1), used for proration. */
export function remainingPeriodFraction(
  periodStart: Date,
  periodEnd: Date,
  now: Date = new Date(),
): number {
  const total = daysBetween(periodStart, periodEnd);
  if (total <= 0) return 0;
  const remaining = daysBetween(now, periodEnd);
  return Math.min(1, Math.max(0, remaining / total));
}

export interface Proration {
  /** Value of the remaining current period (credit toward the new plan). */
  credit: number;
  /** Pro-rated portion of the new plan for the remaining period. */
  proratedNew: number;
  /** Net amount due now (positive = charge, negative = credit carried forward). */
  netDue: number;
}

/**
 * Compute the proration when switching plans mid-period.
 * Prices are monthly reference prices.
 */
export function computeProration(
  currentMonthlyPrice: number,
  newMonthlyPrice: number,
  remainingFraction: number,
): Proration {
  const credit = roundMoney(currentMonthlyPrice * remainingFraction);
  const proratedNew = roundMoney(newMonthlyPrice * remainingFraction);
  return {
    credit,
    proratedNew,
    netDue: roundMoney(proratedNew - credit),
  };
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface TimeResolvedStatusParams {
  status: SubscriptionStatus;
  now?: Date;
  trialEndsAt?: Date | null;
  periodEnd: Date;
  gracePeriodEnd?: Date | null;
  pausedAt?: Date | null;
  resumeAt?: Date | null;
}

/**
 * Resolve the effective subscription status given the current time.
 * Handles: trial expiry, payment grace windows, suspension after grace,
 * and automatic pause resume. Cancelled/expired are terminal (until reactivation).
 */
export function resolveSubscriptionStatus(params: TimeResolvedStatusParams): SubscriptionStatus {
  const now = params.now ?? new Date();
  const { status } = params;

  if (status === 'cancelled' || status === 'expired' || status === 'suspended') {
    return status;
  }

  if (status === 'paused') {
    if (params.resumeAt && params.resumeAt <= now) return 'active';
    return 'paused';
  }

  if (status === 'trial') {
    if (params.trialEndsAt && params.trialEndsAt <= now) {
      return 'past_due';
    }
    return 'trial';
  }

  if (status === 'past_due') {
    if (params.gracePeriodEnd) {
      if (now > params.gracePeriodEnd) return 'suspended';
      return 'grace_period';
    }
    return 'past_due';
  }

  if (status === 'grace_period') {
    if (params.gracePeriodEnd && now > params.gracePeriodEnd) return 'suspended';
    return 'grace_period';
  }

  // active
  if (now > params.periodEnd) {
    return 'past_due';
  }
  return 'active';
}

export interface RenewalPreview {
  interval: BillingInterval;
  nextPeriodStart: Date;
  nextPeriodEnd: Date;
  daysUntilRenewal: number;
  amountDue: number;
}

/** Preview the next renewal for a subscription (used by UI and the renewal job). */
export function previewRenewal(params: {
  interval: BillingInterval;
  monthlyPrice: number;
  yearlyPrice: number | null;
  periodEnd: Date;
  now?: Date;
}): RenewalPreview {
  const now = params.now ?? new Date();
  const price =
    params.interval === 'yearly' ? (params.yearlyPrice ?? params.monthlyPrice * 12) : params.monthlyPrice;
  const nextPeriodStart = new Date(params.periodEnd);
  const nextPeriodEnd = computePeriodDates(params.interval, nextPeriodStart).end;
  return {
    interval: params.interval,
    nextPeriodStart,
    nextPeriodEnd,
    daysUntilRenewal: daysBetween(now, params.periodEnd),
    amountDue: roundMoney(price),
  };
}

/** Standard cancellation reasons (stored for churn analysis). */
export const CANCEL_REASONS = [
  'too_expensive',
  'missing_features',
  'poor_support',
  'switching_product',
  'no_longer_needed',
  'other',
] as const;

export type CancelReason = (typeof CANCEL_REASONS)[number];

export function isValidCancelReason(value: string): value is CancelReason {
  return (CANCEL_REASONS as readonly string[]).includes(value);
}
