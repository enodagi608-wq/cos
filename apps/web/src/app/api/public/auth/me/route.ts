import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { unauthorized, internalError } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { assertSameOrigin } from '@/lib/api/security';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'public-auth-me-get', 60, 60_000);
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return unauthorized('Not signed in');

    const { data: patient } = await supabase
      .from('patients')
      .select('id, name, email, phone, clinic_id, communication_preferences, consent_for_contact')
      .eq('auth_uid', user.id)
      .is('deleted_at', null)
      .maybeSingle();

    return NextResponse.json({ data: { user_id: user.id, patient: patient ?? null } });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

export async function POST(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'public-auth-me-signout', 30, 60_000);
    assertSameOrigin(request);
    const supabase = await createServerSupabaseClient();
    await supabase.auth.signOut();
    return NextResponse.json({ data: { signed_out: true } });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
