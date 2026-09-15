import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { unauthorized, internalError } from '@/lib/api/errors';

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

export async function POST(_request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    await supabase.auth.signOut();
    return NextResponse.json({ data: { signed_out: true } });
  } catch {
    return internalError();
  }
}
