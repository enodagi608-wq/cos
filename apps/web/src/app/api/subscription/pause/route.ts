export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { fromZodError, internalError } from '@/lib/api/errors';
import { can } from '@/lib/permissions/roles';
import { pauseSubscriptionSchema } from '@/lib/validators/billing';
import { pauseSubscription } from '@/lib/billing/subscriptions';

export async function POST(request: NextRequest) {
  try {
    const { clinicId, role } = await requireClinicAccess();
    if (!can(role).manage('subscription')) {
      return NextResponse.json({ code: 'FORBIDDEN', message: 'Only clinic owners can pause the subscription' }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    const parsed = pauseSubscriptionSchema.safeParse(body ?? {});
    if (!parsed.success) return fromZodError(parsed.error);

    await pauseSubscription({
      clinicId,
      reason: parsed.data.reason,
      resumeAt: parsed.data.resume_at,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof NextResponse) return error;
    console.error('Subscription pause failed:', error);
    return internalError();
  }
}
