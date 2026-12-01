export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { assertSameOrigin, assertUuid, isSafeAvatarUrl } from '@/lib/api/security';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { sendMessageSchema } from '@/lib/validators/communication';
import { fromZodError, badRequest, notFound } from '@/lib/api/errors';

export async function GET(request: NextRequest, { params }: { params: Promise<{ conversationId: string }> }) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();
    const { conversationId } = await params;
    assertUuid(conversationId, 'conversation ID');

    const { data: conversation } = await supabase
      .from('conversations')
      .select('id')
      .eq('id', conversationId)
      .eq('clinic_id', clinicId)
      .single();
    if (!conversation) return notFound('Conversation not found');

    const url = new URL(request.url);
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(url.searchParams.get('page_size') || '50', 10) || 50));

    const { data, count, error } = await supabase
      .from('messages')
      .select('*', { count: 'exact' })
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);

    if (error) return badRequest('Unable to load messages');

    return NextResponse.json({ data: data ?? [], total: count ?? 0, page, page_size: pageSize });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ conversationId: string }> }) {
  try {
    assertSameOrigin(request);
    rateLimitOrThrow(request, 'conversation-message', 60, 60_000);

    const { supabase, clinicId, role, internalUserId } = await requireClinicAccess();
    const { conversationId } = await params;
    assertUuid(conversationId, 'conversation ID');

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = sendMessageSchema.safeParse({ ...body, conversation_id: conversationId });
    if (!parsed.success) return fromZodError(parsed.error);

    if (parsed.data.attachment_url && !isSafeAvatarUrl(parsed.data.attachment_url)) {
      return badRequest('Invalid attachment URL');
    }

    const { data: conversation } = await supabase
      .from('conversations')
      .select('id')
      .eq('id', conversationId)
      .eq('clinic_id', clinicId)
      .single();
    if (!conversation) return notFound('Conversation not found');

    const senderRole = (['owner', 'manager', 'receptionist', 'doctor', 'nurse'].includes(role)
      ? role
      : 'receptionist') as 'owner' | 'manager' | 'receptionist' | 'doctor' | 'nurse';

    const { data, error } = await supabase
      .from('messages')
      .insert({
        conversation_id: conversationId,
        sender_id: internalUserId,
        sender_role: senderRole,
        content: parsed.data.content,
        message_type: parsed.data.message_type ?? 'text',
        attachment_url: parsed.data.attachment_url ?? null,
        is_read: false,
      })
      .select()
      .single();

    if (error) return badRequest('Unable to send message');

    return NextResponse.json(data, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
