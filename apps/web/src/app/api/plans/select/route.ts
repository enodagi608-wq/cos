import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/api/utils';
import { assertSameOrigin } from '@/lib/api/security';
import { badRequest, internalError } from '@/lib/api/errors';
import { getServiceClient } from '@/lib/supabase/service';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const { user } = await requireAuth();
    const body = (await request.json().catch(() => null)) as {
      plan_id?: string;
      billing_interval?: string;
    } | null;
    if (!body?.plan_id) {
      return badRequest('Plan is required');
    }

    const interval = body.billing_interval === 'yearly' ? 'yearly' : 'monthly';
    const supabase = getServiceClient();

    const { data: userRow } = await supabase
      .from('users')
      .select('id')
      .eq('auth_uid', user.id)
      .single();
    if (!userRow) return badRequest('User not found');

    const { data: plan } = await supabase
      .from('plans')
      .select('*')
      .eq('id', body.plan_id)
      .eq('status', 'active')
      .single();
    if (!plan) return badRequest('Plan not found');

    await supabase
      .from('users')
      .update({ selected_plan_id: plan.id, registration_status: 'clinic_setup' })
      .eq('id', userRow.id);

    const { data: clinicUser } = await supabase
      .from('clinic_users')
      .select('clinic_id')
      .eq('user_id', userRow.id)
      .eq('status', 'active')
      .maybeSingle();

    if (clinicUser?.clinic_id) {
      const now = new Date();
      const trialEnd = new Date(now);
      trialEnd.setUTCDate(trialEnd.getUTCDate() + (plan.trial_days || 14));
      const periodEnd = new Date(now);
      if (interval === 'yearly') {
        periodEnd.setUTCFullYear(periodEnd.getUTCFullYear() + 1);
      } else {
        periodEnd.setUTCMonth(periodEnd.getUTCMonth() + 1);
      }

      const { data: subscription } = await supabase
        .from('clinic_subscriptions')
        .upsert(
          {
            clinic_id: clinicUser.clinic_id,
            plan_id: plan.id,
            status: 'trialing',
            billing_interval: interval,
            trial_start: now.toISOString(),
            trial_end: trialEnd.toISOString(),
            current_period_start: now.toISOString(),
            current_period_end: periodEnd.toISOString(),
            plan_version_snapshot: { plan_id: plan.id, name: plan.name, slug: plan.slug },
          },
          { onConflict: 'clinic_id' },
        )
        .select('id')
        .single();

      if (subscription) {
        await supabase
          .from('clinics')
          .update({ subscription_id: subscription.id, registration_status: 'onboarding' })
          .eq('id', clinicUser.clinic_id);
      }
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
