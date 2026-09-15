import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { unauthorized, badRequest, conflict, internalError } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { assertJsonRequest, assertSameOrigin } from '@/lib/api/security';

export const runtime = 'nodejs';

/**
 * Patient privacy: request deletion of all personal data.
 * Creates a data_deletion_requests row; processing is a staff/ops task.
 */
export async function POST(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'patient-delete-request', 3, 60_000);
    assertJsonRequest(request);
    assertSameOrigin(request);

    const body = await request.json().catch(() => null);
    const reason = (body?.reason as string | undefined)?.trim() ?? '';
    if (reason.length > 500) return badRequest('Reason is too long');

    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return unauthorized('Not signed in');

    const { data: patient } = await supabase
      .from('patients')
      .select('id')
      .eq('auth_uid', user.id)
      .is('deleted_at', null)
      .maybeSingle();

    if (!patient) return unauthorized('No patient account linked');

    const { data: existing } = await supabase
      .from('data_deletion_requests')
      .select('id, status')
      .eq('patient_id', patient.id)
      .maybeSingle();

    if (existing) return conflict('A deletion request is already pending');

    const { error } = await supabase.from('data_deletion_requests').insert({
      patient_id: patient.id,
      reason: reason || null,
      status: 'pending',
    });

    if (error) return internalError(error.message);

    return NextResponse.json({ data: { requested: true } }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
