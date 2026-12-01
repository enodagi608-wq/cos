import { NextRequest, NextResponse } from 'next/server';
import { assertAdminJsonRequest, assertAdminOrigin, requireAdmin } from '@/lib/admin/auth';
import { ticketStatusSchema, ticketReplySchema } from '@/lib/admin/validators';
import { fromZodError, badRequest } from '@/lib/admin/errors';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const { supabase } = await requireAdmin();

    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    const page = Math.max(1, parseInt(url.searchParams.get('page') ?? '1', 10) || 1);
    const pageSize = Math.min(50, Math.max(10, parseInt(url.searchParams.get('page_size') ?? '20', 10) || 20));

    const { data, error } = await supabase.rpc('list_platform_support_ticket_metadata', {
      p_status: status || null,
      p_offset: (page - 1) * pageSize,
      p_limit: pageSize,
    });
    if (error || !data) return badRequest('Unable to load support ticket metadata');
    return NextResponse.json(
      { ...data, page, page_size: pageSize },
      { headers: { 'Cache-Control': 'no-store, private' } },
    );
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    assertAdminOrigin(request);
    assertAdminJsonRequest(request);
    const { supabase } = await requireAdmin();

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = ticketStatusSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const { data: ticketContext, error: contextError } = await supabase.rpc('get_platform_support_ticket_context', {
      p_ticket_id: parsed.data.ticketId,
    });
    if (contextError || !ticketContext?.id) return badRequest('Ticket not found');

    const { error } = await supabase
      .from('support_tickets')
      .update({ status: parsed.data.status, updated_at: new Date().toISOString() })
      .eq('id', parsed.data.ticketId);

    if (error) return badRequest('Unable to update ticket status');
    return NextResponse.json({
      id: parsed.data.ticketId,
      status: parsed.data.status,
      updated_at: new Date().toISOString(),
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    assertAdminOrigin(request);
    assertAdminJsonRequest(request);
    const { supabase, internalUserId } = await requireAdmin();

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = ticketReplySchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const { data: ticket, error: ticketError } = await supabase.rpc('get_platform_support_ticket_context', {
      p_ticket_id: parsed.data.ticketId,
    });
    if (ticketError || !ticket?.id) return badRequest('Ticket not found');

    const { data, error } = await supabase
      .from('support_ticket_messages')
      .insert({
        ticket_id: ticket.id,
        sender_type: 'support',
        sender_id: internalUserId,
        body: parsed.data.message,
      })
      .select('id, ticket_id, sender_type, sender_id, created_at')
      .single();

    if (error) return badRequest('Unable to post reply');

    if (ticket.status !== 'open' && ticket.status !== 'pending') {
      await supabase
        .from('support_tickets')
        .update({ status: 'open', updated_at: new Date().toISOString() })
        .eq('id', ticket.id);
    }

    return NextResponse.json(data, { status: 201, headers: { 'Cache-Control': 'no-store, private' } });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
