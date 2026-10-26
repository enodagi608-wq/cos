export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { internalError } from '@/lib/api/errors';
import { can } from '@/lib/permissions/roles';
import { resumeSubscription } from '@/lib/billing/subscriptions';

export async function POST() {
  try {
    const { clinicId, role } = await requireClinicAccess();
    if (!can(role).manage('subscription')) {
      return NextResponse.json({ code: 'FORBIDDEN', message: 'Only clinic owners can resume the subscription' }, { status: 403 });
    }

    await resumeSubscription(clinicId);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof NextResponse) return error;
    console.error('Subscription resume failed:', error);
    return internalError();
  }
}
