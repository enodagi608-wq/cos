export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/api/utils';
import { getServiceClient } from '@/lib/supabase/service';
import { internalError } from '@/lib/api/errors';

export async function GET() {
  try {
    const { user } = await requireAuth();
    const service = getServiceClient();

    const { data: userRow } = await service
      .from('users')
      .select('id, selected_plan_id')
      .eq('auth_uid', user.id)
      .maybeSingle();

    if (!userRow) {
      return NextResponse.json({ data: null });
    }

    const { data: clinicUser } = await service
      .from('clinic_users')
      .select('clinic_id')
      .eq('user_id', userRow.id)
      .eq('status', 'active')
      .maybeSingle();

    let planId: string | null = userRow.selected_plan_id ?? null;
    let billingInterval: 'monthly' | 'yearly' = 'monthly';
    let status = 'trialing';
    let trialEnd: string | null = null;

    if (clinicUser?.clinic_id) {
      const { data: clinicSub } = await service
        .from('clinic_subscriptions')
        .select('plan_id, billing_interval, status, trial_end')
        .eq('clinic_id', clinicUser.clinic_id)
        .maybeSingle();

      if (clinicSub?.plan_id) {
        planId = clinicSub.plan_id;
        billingInterval = clinicSub.billing_interval === 'yearly' ? 'yearly' : 'monthly';
        status = clinicSub.status ?? 'trialing';
        trialEnd = clinicSub.trial_end ?? null;
      }
    }

    if (!planId) {
      const { data: starter } = await service
        .from('plans')
        .select('id')
        .eq('status', 'active')
        .order('sort_order', { ascending: true })
        .limit(1)
        .maybeSingle();
      planId = starter?.id ?? null;
    }

    if (!planId) {
      return NextResponse.json({ data: null });
    }

    const { data: plan } = await service
      .from('plans')
      .select('*, plan_prices(*), plan_features(*), plan_limits(*)')
      .eq('id', planId)
      .maybeSingle();

    return NextResponse.json({
      data: plan
        ? {
            plan,
            billing_interval: billingInterval,
            status,
            trial_end: trialEnd,
          }
        : null,
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
