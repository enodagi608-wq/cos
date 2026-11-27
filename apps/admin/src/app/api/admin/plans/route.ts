import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/auth';
import { badRequest } from '@/lib/admin/errors';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const { supabase } = await requireAdmin();
    const { data, error } = await supabase
      .from('plans')
      .select('*, plan_prices(*), plan_features(*), plan_limits(*)')
      .order('sort_order', { ascending: true });
    if (error) return badRequest(error.message);
    return NextResponse.json({ data: data ?? [] });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to fetch plans' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, internalUserId } = await requireAdmin();
    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');
    if (!body.name || !body.slug) return badRequest('Name and slug are required');

    const { data, error } = await supabase
      .from('plans')
      .insert({
        name: body.name,
        slug: body.slug,
        description: body.description,
        description_ar: body.description_ar,
        status: body.status || 'active',
        trial_days: body.trial_days ?? 14,
        is_popular: body.is_popular || false,
        sort_order: body.sort_order || 0,
        created_by: internalUserId,
        updated_by: internalUserId,
      })
      .select()
      .single();

    if (error) return badRequest(error.message);
    return NextResponse.json(data, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to create plan' }, { status: 500 });
  }
}
