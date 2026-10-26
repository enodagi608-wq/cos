export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { fromZodError, internalError } from '@/lib/api/errors';
import { can } from '@/lib/permissions/roles';
import { changePlanSchema } from '@/lib/validators/billing';
import { ensureSubscription, changePlan, getSubscriptionByClinic } from '@/lib/billing/subscriptions';
import { getMonthlyUsage } from '@/lib/billing/usage';
import { buildUsageMeters } from '@/lib/billing/quota';
import { getActivePaymentProvider, getPaymentProviderConfig } from '@/lib/billing/config';
import { getServiceClient } from '@/lib/supabase/service';
import { isPaymentProviderConfigured } from '@cos/payments';
import type { SubscriptionPlan } from '@cos/shared';

export async function GET() {
  try {
    const { clinicId, role } = await requireClinicAccess();
    if (!can(role).view('subscription')) {
      return NextResponse.json({ code: 'FORBIDDEN', message: 'No access to subscription' }, { status: 403 });
    }

    const subscription = await ensureSubscription(clinicId);
    if (!subscription) {
      return NextResponse.json({ code: 'NOT_FOUND', message: 'No subscription available' }, { status: 404 });
    }

    const service = getServiceClient();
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
