export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { badRequest } from '@/lib/api/errors';

export async function GET(request: NextRequest) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();

    const url = new URL(request.url);
    const channel = url.searchParams.get('channel');
    const status = url.searchParams.get('status');
    const unreadOnly = url.searchParams.get('unread_only') === 'true';
    const dateFrom = url.searchParams.get('from');
    const dateTo = url.searchParams.get('to');
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));
    const pageSize = Math.min(100, Math.max(1, parseInt(url.searchParams.get('page_size') || '20', 10)));

    let query = supabase
      .from('notifications')
      .select(`
        *,
        templates:template_id (code, channel, subject),
        appointments:appointment_id (id, start_time, patients:patient_id (id, name, phone))
      `, { count: 'exact' })
      .eq('clinic_id', clinicId)
      .order('created_at', { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);

    if (channel) query = query.eq('channel', channel);
    if (status) query = query.eq('status', status);
    if (unreadOnly) query = query.eq('is_read', false);
    if (dateFrom) query = query.gte('created_at', dateFrom);
    if (dateTo) query = query.lte('created_at', dateTo);

    const [{ data, count, error }, unreadRes] = await Promise.all([
      query,
      supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('clinic_id', clinicId)
        .eq('is_read', false),
    ]);

    if (error) return badRequest(error.message);

    return NextResponse.json({
      data: data ?? [],
      total: count ?? 0,
      unread_count: unreadRes.count ?? 0,
      page,
      page_size: pageSize,
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
