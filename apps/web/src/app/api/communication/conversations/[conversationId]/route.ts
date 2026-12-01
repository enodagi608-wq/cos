export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { badRequest, notFound } from '@/lib/api/errors';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ conversationId: string }> },
) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();
    const { conversationId } = await params;

    const body = (await request.json().catch(() => null)) as { status?: string } | null;
    if (!body?.status || !['active', 'closed'].includes(body.status)) {
      return badRequest('status must be active or closed');
    }

    const { data, error } = await supabase
      .from('conversations')
      .update({
        status: body.status,
        closed_at: body.status === 'closed' ? new Date().toISOString() : null,
      })
      .eq('id', conversationId)
      .eq('clinic_id', clinicId)
      .select()
      .maybeSingle();

    if (error) return badRequest(error.message);
    if (!data) return notFound('Conversation not found');

    return NextResponse.json(data);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
