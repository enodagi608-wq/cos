export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { fromZodError, internalError } from '@/lib/api/errors';
import { can } from '@/lib/permissions/roles';
import { changePlanSchema } from '@/lib/validators/billing';
import { ensureSubscription, changePlan, getSubscriptionByClinic } from '@/lib/billing/subscriptions';
import { getMonthlyUsage } from '@/lib/billing/usage';
import { buildUsageMeters, checkQuota, resolvePlanLimitValue, type PlanLimitRow } from '@/lib/billing/quota';
import { getActivePaymentProvider, getPaymentProviderConfig } from '@/lib/billing/config';
import { getServiceClient } from '@/lib/supabase/service';
import { isPaymentProviderConfigured } from '@cos/payments';
import type { SubscriptionPlan, UsageCounterType } from '@cos/shared';

export async function GET() {
  try {
    const { clinicId, role } = await requireClinicAccess();
    if (!can(role).view('subscription')) {
      return NextResponse.json({ code: 'FORBIDDEN', message: 'No access to subscription' }, { status: 403 });
    }

    const service = getServiceClient();

    // Prefer modern clinic_subscriptions + plans + plan_limits if present
    const { data: modernSub } = await service
      .from('clinic_subscriptions')
      .select('*, plan:plans(*, plan_prices(*), plan_features(*), plan_limits(*))')
      .eq('clinic_id', clinicId)
      .maybeSingle();

    if (modernSub && (modernSub as any).plan) {
      const mPlan = (modernSub as any).plan as {
        id: string;
        name: string;
        slug: string;
        description: string | null;
        sort_order: number;
        plan_prices?: Array<{ billing_interval: string; amount: number }>;
        plan_features?: Array<{ feature_key: string; enabled: boolean }>;
        plan_limits?: PlanLimitRow[];
      };

      const [{ data: activePlans }, usage, doctorsRes, receptionistsRes, patientsRes, monthlyApptsRes] =
        await Promise.all([
          service
            .from('plans')
            .select('*, plan_prices(*), plan_features(*), plan_limits(*)')
            .eq('status', 'active')
            .order('sort_order', { ascending: true }),
          getMonthlyUsage(clinicId, service as never),
          service
            .from('doctors')
            .select('id', { count: 'exact', head: true })
            .eq('clinic_id', clinicId)
            .eq('status', 'active')
            .is('deleted_at', null),
          service
            .from('clinic_users')
            .select('id', { count: 'exact', head: true })
            .eq('clinic_id', clinicId)
            .eq('status', 'active'),
          service
            .from('patients')
            .select('id', { count: 'exact', head: true })
            .eq('clinic_id', clinicId)
            .eq('status', 'active')
            .is('deleted_at', null),
          (() => {
            const start = new Date();
            start.setUTCDate(1);
            start.setUTCHours(0, 0, 0, 0);
            return service
              .from('appointments')
              .select('id', { count: 'exact', head: true })
              .eq('clinic_id', clinicId)
              .is('deleted_at', null)
              .gte('created_at', start.toISOString());
          })(),
        ]);

      const usageMap: Partial<Record<UsageCounterType, number>> = {
        ...usage,
        doctors: doctorsRes.count ?? 0,
        staff_users: receptionistsRes.count ?? 0,
        patients: patientsRes.count ?? 0,
        appointments_per_month: Math.max(usage.appointments ?? 0, monthlyApptsRes.count ?? 0),
        appointments: Math.max(usage.appointments ?? 0, monthlyApptsRes.count ?? 0),
      };

      const meterCounters: UsageCounterType[] = [
        'doctors',
        'staff_users',
        'patients',
        'appointments_per_month',
        'storage_bytes',
        'whatsapp_messages',
        'sms_messages',
        'emails',
        'ai_credits',
      ];

      const meters = meterCounters.map((counterType) => {
        const { limit } = resolvePlanLimitValue(mPlan.plan_limits, mPlan.slug, counterType);
        const used = usageMap[counterType] ?? 0;
        const q = checkQuota(limit, used, 0);
        return {
          counterType,
          limit,
          used,
          remaining: q.remaining,
          percent: limit === null ? null : limit === 0 ? 100 : Math.min(100, Math.round((used / limit) * 100)),
          allowed: q.allowed,
        };
      });

      const mappedPlans = (activePlans ?? []).map((p: any) => {
        const lim = (k: string) => {
          const found = (p.plan_limits as PlanLimitRow[] | undefined)?.find((l) => l.resource_key === k);
          return found ? found.limit_value : null;
        };
        const feat = (k: string) =>
          Boolean((p.plan_features as Array<{ feature_key: string; enabled: boolean }> | undefined)?.find((f) => f.feature_key === k)?.enabled);
        const mPrice = p.plan_prices?.find((pr: any) => pr.billing_interval === 'monthly')?.amount ?? 0;
        const yPrice = p.plan_prices?.find((pr: any) => pr.billing_interval === 'yearly')?.amount ?? null;
        return {
          id: p.id,
          name: p.name,
          code: p.slug,
          description: p.description ?? null,
          price_monthly: Number(mPrice),
          price_yearly: yPrice !== null ? Number(yPrice) : null,
          sort_order: p.sort_order ?? 0,
          max_doctors: lim('doctors'),
          max_receptionists: lim('staff_users'),
          max_patients: lim('patients'),
          max_services: null,
          max_branches: lim('branches'),
          max_storage_mb: lim('storage_mb'),
          monthly_whatsapp: lim('whatsapp_messages') ?? lim('notifications_per_month'),
          monthly_sms: lim('sms_messages') ?? lim('notifications_per_month'),
          monthly_emails: lim('notifications_per_month'),
          monthly_ai_credits: lim('ai_credits'),
          api_access: feat('api_access'),
          priority_support: feat('custom_roles'),
          features: {},
          is_active: p.status === 'active',
          is_public: true,
        };
      });

      const currentMonthly = mPlan.plan_prices?.find((pr) => pr.billing_interval === 'monthly')?.amount ?? 0;
      const currentYearly = mPlan.plan_prices?.find((pr) => pr.billing_interval === 'yearly')?.amount ?? null;

      const provider = getActivePaymentProvider();
      const onlinePayments = isPaymentProviderConfigured(provider, getPaymentProviderConfig(provider));

      return NextResponse.json({
        subscription: {
          id: modernSub.id,
          clinic_id: modernSub.clinic_id,
          plan_id: modernSub.plan_id,
          status: modernSub.status === 'trialing' ? 'trial' : modernSub.status,
          trial_ends_at: modernSub.trial_end ?? null,
          current_period_start: modernSub.current_period_start ?? modernSub.created_at,
          current_period_end: modernSub.current_period_end ?? modernSub.trial_end ?? modernSub.created_at,
          cancelled_at: null,
          grace_period_end: modernSub.grace_ends_at ?? null,
          billing_interval: modernSub.billing_interval ?? 'monthly',
          paused_at: null,
          pause_reason: null,
          resume_at: null,
          cancel_reason: null,
          last_payment_at: null,
          next_payment_at: modernSub.current_period_end ?? null,
          plan: {
            id: mPlan.id,
            name: mPlan.name,
            code: mPlan.slug,
            price_monthly: Number(currentMonthly),
            price_yearly: currentYearly !== null ? Number(currentYearly) : null,
          },
        },
        plans: mappedPlans,
        usage_meters: meters,
        payment: { provider, online_payments: onlinePayments },
      });
    }

    const subscription = await ensureSubscription(clinicId);
    if (!subscription) {
      return NextResponse.json({ code: 'NOT_FOUND', message: 'No subscription available' }, { status: 404 });
    }

    const [plansData, usage] = await Promise.all([
      service
        .from('subscription_plans')
        .select('*')
        .eq('is_active', true)
        .eq('is_public', true)
        .order('sort_order', { ascending: true }),
      getMonthlyUsage(clinicId),
    ]);
    const plans = (plansData.data ?? []) as SubscriptionPlan[];

    const planRow = subscription.plan
      ? {
          id: subscription.plan_id,
          name: subscription.plan.name,
          code: subscription.plan.code,
          price_monthly: subscription.plan.price_monthly,
          price_yearly: subscription.plan.price_yearly,
        }
      : null;

    const meters = buildUsageMeters(
      {
        id: subscription.plan_id,
        name: planRow?.name ?? 'Starter',
        code: planRow?.code ?? 'starter',
        price_monthly: planRow?.price_monthly ?? 0,
        price_yearly: planRow?.price_yearly ?? null,
        sort_order: 0,
        description: null,
        max_doctors: null,
        max_patients: null,
        features: {},
        is_active: true,
        max_receptionists: null,
        max_services: null,
        max_branches: null,
        max_storage_mb: null,
        monthly_whatsapp: null,
        monthly_sms: null,
        monthly_emails: null,
        monthly_ai_credits: null,
        api_access: false,
        priority_support: false,
        is_public: true,
      },
      usage,
    );

    const provider = getActivePaymentProvider();
    const onlinePayments = isPaymentProviderConfigured(provider, getPaymentProviderConfig(provider));

    return NextResponse.json({
      subscription: {
        id: subscription.id,
        clinic_id: subscription.clinic_id,
        plan_id: subscription.plan_id,
        status: subscription.status,
        trial_ends_at: subscription.trial_ends_at,
        current_period_start: subscription.current_period_start,
        current_period_end: subscription.current_period_end,
        cancelled_at: subscription.cancelled_at,
        grace_period_end: subscription.grace_period_end,
        billing_interval: subscription.billing_interval,
        paused_at: subscription.paused_at,
        pause_reason: subscription.pause_reason,
        resume_at: subscription.resume_at,
        cancel_reason: subscription.cancel_reason,
        last_payment_at: subscription.last_payment_at,
        next_payment_at: subscription.next_payment_at,
        plan: planRow,
      },
      plans,
      usage_meters: meters,
      payment: { provider, online_payments: onlinePayments },
    });
  } catch (error) {
    if (error instanceof NextResponse) return error;
    console.error('Subscription GET failed:', error);
    return internalError();
  }
}

export async function POST(request: NextRequest) {
  try {
    const { clinicId, role } = await requireClinicAccess();
    if (!can(role).manage('subscription')) {
      return NextResponse.json({ code: 'FORBIDDEN', message: 'Only clinic owners can change the plan' }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    const parsed = changePlanSchema.safeParse(body ?? {});
    if (!parsed.success) return fromZodError(parsed.error);

    const service = getServiceClient();
    // Support changing modern `plans` + `clinic_subscriptions` directly when target planId is in `plans`
    const { data: modernTargetPlan } = await service
      .from('plans')
      .select('*')
      .eq('id', parsed.data.plan_id)
      .eq('status', 'active')
      .maybeSingle();

    if (modernTargetPlan) {
      const interval = parsed.data.billing_interval ?? 'monthly';
      const now = new Date();
      const trialEnd = new Date(now);
      trialEnd.setUTCDate(trialEnd.getUTCDate() + (modernTargetPlan.trial_days || 14));
      const periodEnd = new Date(now);
      if (interval === 'yearly') {
        periodEnd.setUTCFullYear(periodEnd.getUTCFullYear() + 1);
      } else {
        periodEnd.setUTCMonth(periodEnd.getUTCMonth() + 1);
      }

      const { data: updatedModern } = await service
        .from('clinic_subscriptions')
        .upsert(
          {
            clinic_id: clinicId,
            plan_id: modernTargetPlan.id,
            status: 'trialing',
            billing_interval: interval,
            trial_start: now.toISOString(),
            trial_end: trialEnd.toISOString(),
            current_period_start: now.toISOString(),
            current_period_end: periodEnd.toISOString(),
            plan_version_snapshot: {
              plan_id: modernTargetPlan.id,
              name: modernTargetPlan.name,
              slug: modernTargetPlan.slug,
            },
          },
          { onConflict: 'clinic_id' },
        )
        .select('*')
        .single();

      return NextResponse.json({
        success: true,
        subscription: updatedModern
          ? {
              ...updatedModern,
              status: updatedModern.status === 'trialing' ? 'trial' : updatedModern.status,
              plan: {
                id: modernTargetPlan.id,
                name: modernTargetPlan.name,
                code: modernTargetPlan.slug,
                price_monthly: 0,
                price_yearly: null,
              },
            }
          : null,
      });
    }

    const result = await changePlan({
      clinicId,
      planId: parsed.data.plan_id,
      interval: parsed.data.billing_interval,
      collectPayment: parsed.data.collect_payment,
    });

    const updated = await getSubscriptionByClinic(clinicId);
    return NextResponse.json({ success: true, ...result, subscription: updated });
  } catch (error) {
    if (error instanceof NextResponse) return error;
    console.error('Subscription POST failed:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json({ code: 'BILLING_ERROR', message }, { status: 400 });
  }
}
