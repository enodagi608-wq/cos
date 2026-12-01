export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { badRequest } from '@/lib/api/errors';

export async function GET(request: NextRequest) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();

    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    const type = url.searchParams.get('type');
    const rawPage = parseInt(url.searchParams.get('page') || '1', 10);
    const rawPageSize = parseInt(url.searchParams.get('page_size') || '20', 10);
    const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
    const pageSize = Number.isFinite(rawPageSize) ? Math.min(100, Math.max(1, rawPageSize)) : 20;

    let query = supabase
      .from('jobs')
      .select('*', { count: 'exact' })
      .eq('clinic_id', clinicId)
      .order('created_at', { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);

    if (status) query = query.eq('status', status);
    if (type) query = query.eq('type', type);

    const { data, count, error } = await query;
    if (error) return badRequest(error.message);

    return NextResponse.json({ data: data ?? [], total: count ?? 0, page, page_size: pageSize });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
