import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/auth';
import { ticketStatusSchema, ticketReplySchema } from '@/lib/admin/validators';
import { fromZodError, badRequest } from '@/lib/admin/errors';

export async function GET(request: NextRequest) {
  try {
    const { supabase } = await requireAdmin();

    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    const page = Math.max(1, parseInt(url.searchParams.get('page') ?? '1'));
    const pageSize = Math.min(50, Math.max(10, parseInt(url.searchParams.get('page_size') ?? '20')));

    let query = supabase
      .from('support_tickets')
      .select('*, clinics:clinic_id (name)', { count: 'exact' })
      .order('updated_at', { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);

    if (status) query = query.eq('status', status);

    const { data, count, error } = await query;
    if (error) return badRequest(error.message);
    return NextResponse.json({ data: data ?? [], total: count ?? 0, page, page_size: pageSize });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { supabase } = await requireAdmin();
    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = ticketStatusSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const { data, error } = await supabase
      .from('support_tickets')
      .update({ status: parsed.data.status, updated_at: new Date().toISOString() })
      .eq('id', parsed.data.ticketId)
      .select()
      .single();

    if (error) return badRequest(error.message);
    return NextResponse.json(data);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireAdmin();
    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = ticketReplySchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const { data: ticket } = await supabase
      .from('support_tickets')
      .select('id, status, clinic_id')
      .eq('id', parsed.data.ticketId)
      .single();
    if (!ticket) return badRequest('Ticket not found');

    const { data, error } = await supabase
      .from('support_ticket_messages')
      .insert({
        ticket_id: ticket.id,
        sender_type: 'staff',
        sender_id: user.id,
        body: parsed.data.message,
      })
      .select()
      .single();

    if (error) return badRequest(error.message);

    if (ticket.status !== 'open' && ticket.status !== 'pending') {
      await supabase
        .from('support_tickets')
        .update({ status: 'open', updated_at: new Date().toISOString() })
        .eq('id', ticket.id);
    }

    return NextResponse.json(data, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
