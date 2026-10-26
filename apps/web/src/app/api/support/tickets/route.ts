export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { fromZodError, internalError } from '@/lib/api/errors';
import { createSupportTicketSchema } from '@/lib/validators/billing';

export async function GET(request: NextRequest) {
  try {
    const { clinicId, supabase } = await requireClinicAccess();
    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    const page = Math.max(1, Number(url.searchParams.get('page') ?? '1'));
    const pageSize = Math.min(50, Math.max(1, Number(url.searchParams.get('page_size') ?? '20')));

    let query = supabase
      .from('support_tickets')
      .select('*', { count: 'exact' })
      .eq('clinic_id', clinicId)
      .order('created_at', { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);

    if (status && ['open', 'pending', 'resolved', 'closed'].includes(status)) {
      query = query.eq('status', status);
    }

    const { data, count, error } = await query;
    if (error) throw error;

    return NextResponse.json({ data, total: count ?? 0, page, page_size: pageSize });
  } catch (error) {
    if (error instanceof NextResponse) return error;
    console.error('Tickets GET failed:', error);
    return internalError();
  }
}

export async function POST(request: NextRequest) {
  try {
    const { clinicId, user, supabase } = await requireClinicAccess();
    const body = await request.json().catch(() => null);
    const parsed = createSupportTicketSchema.safeParse(body ?? {});
    if (!parsed.success) return fromZodError(parsed.error);

    const { data, error } = await supabase
      .from('support_tickets')
      .insert({
        clinic_id: clinicId,
        subject: parsed.data.subject,
        description: parsed.data.description,
        priority: parsed.data.priority,
        status: 'open',
        created_by: user.id,
      })
      .select('*')
      .single();

    if (error) throw error;
    return NextResponse.json({ data }, { status: 201 });
  } catch (error) {
    if (error instanceof NextResponse) return error;
    console.error('Ticket create failed:', error);
    return internalError();
  }
}
