export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { fromZodError, internalError } from '@/lib/api/errors';
import { can } from '@/lib/permissions/roles';
import { cancelSubscriptionSchema } from '@/lib/validators/billing';
import { cancelSubscription } from '@/lib/billing/subscriptions';

export async function POST(request: NextRequest) {
  try {
    const { clinicId, role } = await requireClinicAccess();
    if (!can(role).manage('subscription')) {
      return NextResponse.json({ code: 'FORBIDDEN', message: 'Only clinic owners can cancel the subscription' }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    const parsed = cancelSubscriptionSchema.safeParse(body ?? {});
    if (!parsed.success) return fromZodError(parsed.error);

    await cancelSubscription({
      clinicId,
      reason: parsed.data.reason,
      atPeriodEnd: parsed.data.at_period_end,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof NextResponse) return error;
    console.error('Subscription cancel failed:', error);
    return internalError();
  }
}
