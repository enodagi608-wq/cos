export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/api/utils';
import { badRequest, forbidden, internalError } from '@/lib/api/errors';

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireAuth();
    const body = (await request.json().catch(() => null)) as { clinic_id?: string } | null;
    if (!body?.clinic_id) return badRequest('clinic_id is required');

    const { data: internalUser } = await supabase
      .from('users')
      .select('id')
      .eq('auth_uid', user.id)
      .maybeSingle();

    if (!internalUser) return forbidden('No associated internal user');

    const { data: membership } = await supabase
      .from('clinic_users')
      .select('clinic_id, role, is_owner, clinics:clinic_id(id, name)')
      .eq('clinic_id', body.clinic_id)
      .eq('user_id', internalUser.id)
      .eq('status', 'active')
      .maybeSingle();

    if (!membership) return forbidden('You do not have access to that clinic');

    await supabase.rpc('set_active_clinic', { p_clinic_id: body.clinic_id });

    const response = NextResponse.json({
      success: true,
      clinic_id: body.clinic_id,
      role: membership.role,
    });
    response.cookies.set('cos-active-clinic', body.clinic_id, {
      path: '/',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 30,
    });
    return response;
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
