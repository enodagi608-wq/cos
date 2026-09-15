import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { patientPreferencesSchema } from '@/lib/validators/public-booking';
import { fromZodError, unauthorized, badRequest, internalError } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { assertJsonRequest, assertSameOrigin } from '@/lib/api/security';

export const runtime = 'nodejs';

export async function GET(_request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return unauthorized('Not signed in');

    const { data: patient } = await supabase
      .from('patients')
      .select('id, name, email, phone, gender, birth_date, communication_preferences, consent_for_contact, created_at')
      .eq('auth_uid', user.id)
      .is('deleted_at', null)
      .maybeSingle();

    if (!patient) return unauthorized('No patient account linked');

    return NextResponse.json({ data: patient });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

export async function PUT(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'patient-profile-update', 20, 60_000);
    assertJsonRequest(request);
    assertSameOrigin(request);

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = patientPreferencesSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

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

    const { error } = await supabase
      .from('patients')
      .update({
        communication_preferences: parsed.data.communication_preferences,
        consent_for_contact: parsed.data.consent_for_contact,
        updated_at: new Date().toISOString(),
      })
      .eq('id', patient.id);

    if (error) return internalError(error.message);

    return NextResponse.json({ data: { saved: true } });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
