export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/auth';
import { badRequest } from '@/lib/admin/errors';

export async function GET(request: NextRequest) {
  try {
    const { supabase } = await requireAdmin();

    const url = new URL(request.url);
    const search = url.searchParams.get('search')?.trim() ?? '';
    const page = Math.max(1, parseInt(url.searchParams.get('page') ?? '1'));
    const pageSize = Math.min(50, Math.max(10, parseInt(url.searchParams.get('page_size') ?? '20')));

    let query = supabase
      .from('clinics')
      .select(
        `
        *,
        subscriptions (
          id, status, plan_id, billing_interval, current_period_end, trial_ends_at, next_payment_at,
          plans:plan_id (name, code, price_monthly)
        )
      `,
        { count: 'exact' },
      )
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);

    if (search) query = query.or(`name.ilike.%${search}%,name_ar.ilike.%${search}%`);

    const { data, count, error } = await query;
    if (error) return badRequest(error.message);

    return NextResponse.json({ data: data ?? [], total: count ?? 0, page, page_size: pageSize });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
