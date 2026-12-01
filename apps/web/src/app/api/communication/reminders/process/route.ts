export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { assertSameOrigin } from '@/lib/api/security';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { can, type UserRole } from '@/lib/permissions/roles';
import { forbidden } from '@/lib/api/errors';
import { processPendingReminders } from '@/lib/communication/process-reminders';

const BATCH_LIMIT = 50;

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    rateLimitOrThrow(request, 'reminders-process', 10, 60_000);
    const { supabase, clinicId, role } = await requireClinicAccess();

    if (!can(role as UserRole).manage('communication')) {
      return forbidden('Insufficient permission to process reminder jobs');
    }

    const url = new URL(request.url);
    const limit = Math.min(
      Math.max(1, parseInt(url.searchParams.get('limit') || String(BATCH_LIMIT), 10) || BATCH_LIMIT),
      BATCH_LIMIT,
    );

    const result = await processPendingReminders(supabase, { clinicId, limit });
    return NextResponse.json(result);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
