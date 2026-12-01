import { NextRequest, NextResponse } from 'next/server';
import {
  assertAdminJsonRequest,
  assertAdminOrigin,
  requireAdmin,
  requireSuperAdmin,
} from '@/lib/admin/auth';
import { subscriptionActionSchema } from '@/lib/admin/validators';
import { applySubscriptionAction } from '@/lib/admin/subscriptions';
import { fromZodError, badRequest } from '@/lib/admin/errors';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const { supabase } = await requireAdmin();

    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    const search = url.searchParams.get('search')?.trim();
    const page = Math.max(1, parseInt(url.searchParams.get('page') ?? '1', 10) || 1);
    const pageSize = Math.min(50, Math.max(10, parseInt(url.searchParams.get('page_size') ?? '20', 10) || 20));

    let query = supabase
      .from('subscriptions')
      .select(
        `
        *,
        clinics:clinic_id (id, name),
        plans:plan_id (id, name, code, price_monthly)
      `,
        { count: 'exact' },
      )
      .order('created_at', { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);

    if (status) query = query.eq('status', status);

    const { data, count, error } = await query;
    if (error) return badRequest('Unable to load subscriptions');

    let rows = data ?? [];
    if (search) {
      const needle = search.toLowerCase();
      rows = rows.filter(
        (row) =>
          row.clinics?.name?.toLowerCase().includes(needle) ||
          row.id.includes(needle),
      );
    }

    return NextResponse.json({ data: rows, total: count ?? 0, page, page_size: pageSize });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    assertAdminOrigin(request);
    assertAdminJsonRequest(request);
    const { supabase, internalUserId } = await requireSuperAdmin();

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = subscriptionActionSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const result = await applySubscriptionAction(supabase, internalUserId, parsed.data);

    if (result.status !== 'success') {
      return NextResponse.json({ code: 'ACTION_REJECTED', message: result.message }, { status: 409 });
    }
    return NextResponse.json({ ok: true });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
