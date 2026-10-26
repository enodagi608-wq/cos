import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { forbidden, internalError } from '@/lib/api/errors';
import { assertJsonRequest, assertSameOrigin } from '@/lib/api/security';

export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ grantId: string }> };

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  try {
    assertJsonRequest(request);
    assertSameOrigin(request);
    const { supabase, role } = await requireClinicAccess();
    if (role !== 'owner') return forbidden('Clinic owner access required');

    const { grantId } = await params;
    const { error } = await supabase.rpc('revoke_support_access_grant', {
      p_grant_id: grantId,
      p_reason: null,
    });
    if (error) return forbidden('Unable to revoke this support grant');
    return NextResponse.json({ data: { revoked: true } }, { headers: { 'Cache-Control': 'no-store, private' } });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
