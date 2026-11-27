import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/api/utils';
import { badRequest, internalError } from '@/lib/api/errors';
import { getServiceClient } from '@/lib/supabase/service';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const body = await request.json().catch(() => null);
    if (!body?.plan_id) {
      return badRequest('Plan is required');
    }

    const supabase = getServiceClient();

    // Get user record
    const { data: userRow } = await supabase.from('users').select('id').eq('auth_uid', user.id).single();
    if (!userRow) return badRequest('User not found');

    // Update user with selected plan
    await supabase.from('users').update({ selected_plan_id: body.plan_id, registration_status: 'clinic_setup' }).eq('id', userRow.id);

    // Get plan details
    const { data: plan } = await supabase.from('plans').select('*').eq('id', body.plan_id).single();
    if (!plan) return badRequest('Plan not found');

    // If user has a clinic, create subscription
    const { data: clinicUser } = await supabase.from('clinic_users').select('clinic_id').eq('user_id', userRow.id).maybeSingle();
    if (clinicUser?.clinic_id) {
      const trialEnd = new Date();
      trialEnd.setDate(trialEnd.getDate() + (plan.trial_days || 14));

      const { data: subscription } = await supabase
        .from('clinic_subscriptions')
        .insert({
          clinic_id: clinicUser.clinic_id,
          plan_id: plan.id,
          status: 'trialing',
          billing_interval: body.billing_interval || 'monthly',
          trial_start: new Date().toISOString(),
          trial_end: trialEnd.toISOString(),
          plan_version_snapshot: { plan_id: plan.id, name: plan.name },
        })
        .select()
        .single();

      if (subscription) {
        await supabase.from('clinics').update({ subscription_id: subscription.id, registration_status: 'onboarding' }).eq('id', clinicUser.clinic_id);
      }
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
