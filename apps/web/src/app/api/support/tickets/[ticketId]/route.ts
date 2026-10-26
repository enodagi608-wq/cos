export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { fromZodError, internalError, notFound } from '@/lib/api/errors';
import { replyTicketSchema, updateTicketStatusSchema } from '@/lib/validators/billing';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ ticketId: string }> },
) {
  try {
    const { clinicId, supabase } = await requireClinicAccess();
    const { ticketId } = await params;

    const { data: ticket, error } = await supabase
      .from('support_tickets')
      .select('*')
      .eq('id', ticketId)
      .eq('clinic_id', clinicId)
      .maybeSingle();

    if (error || !ticket) return notFound('Ticket not found');

    const { data: messages } = await supabase
      .from('support_ticket_messages')
      .select('*')
      .eq('ticket_id', ticketId)
      .order('created_at', { ascending: true });

    return NextResponse.json({ data: ticket, messages: messages ?? [] });
  } catch (error) {
    if (error instanceof NextResponse) return error;
    console.error('Ticket GET failed:', error);
    return internalError();
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ ticketId: string }> },
) {
  try {
    const { clinicId, user, supabase } = await requireClinicAccess();
    const { ticketId } = await params;

    const { data: ticket, error: ticketError } = await supabase
      .from('support_tickets')
      .select('id, status')
      .eq('id', ticketId)
      .eq('clinic_id', clinicId)
      .maybeSingle();

    if (ticketError || !ticket) return notFound('Ticket not found');

    const body = await request.json().catch(() => null);
    const reply = replyTicketSchema.safeParse({ ...(body ?? {}), ticket_id: ticketId });
    if (!reply.success) return fromZodError(reply.error);

    const { error } = await supabase.from('support_ticket_messages').insert({
      ticket_id: ticketId,
      sender_id: user.id,
      sender_type: 'clinic',
      body: reply.data.body,
    });

    if (error) throw error;

    const statusUpdate = updateTicketStatusSchema.safeParse({ status: 'open' });
    if (statusUpdate.success && ticket.status !== 'open') {
      await supabase.from('support_tickets').update({ status: 'open' }).eq('id', ticketId);
    }

    return NextResponse.json({ success: true }, { status: 201 });
  } catch (error) {
    if (error instanceof NextResponse) return error;
    console.error('Ticket reply failed:', error);
    return internalError();
  }
}
