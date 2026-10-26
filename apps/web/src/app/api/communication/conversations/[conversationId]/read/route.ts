export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { badRequest, notFound } from '@/lib/api/errors';

export async function PUT(_request: NextRequest, { params }: { params: Promise<{ conversationId: string }> }) {
  try {
    const { supabase, clinicId, user } = await requireClinicAccess();
    const { conversationId } = await params;

    const { data: conversation } = await supabase
      .from('conversations')
      .select('id')
      .eq('id', conversationId)
      .eq('clinic_id', clinicId)
      .single();
    if (!conversation) return notFound('Conversation not found');

    const { error } = await supabase
      .from('messages')
      .update({ is_read: true })
      .eq('conversation_id', conversationId)
      .eq('is_read', false)
      .neq('sender_id', user.id);

    if (error) return badRequest(error.message);

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
