import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/auth';
import { planSchema } from '@/lib/admin/validators';
import { fromZodError, badRequest, notFound } from '@/lib/admin/errors';

export async function GET(request: NextRequest) {
  try {
    const { supabase } = await requireAdmin();
    const url = new URL(request.url);
    const all = url.searchParams.get('all') === '1';
    const includeInactive = url.searchParams.get('include_inactive') === '1';

    let query = supabase
      .from('subscription_plans')
      .select('*')
      .order('sort_order', { ascending: true });

    if (!all && !includeInactive) {
      query = query.eq('is_active', true).eq('is_public', true);
    }

    const { data, error } = await query;
    if (error) return badRequest(error.message);
    return NextResponse.json({ data: data ?? [] });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase } = await requireAdmin();
    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = planSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const { id, ...rest } = parsed.data;
    void id;

    const { data, error } = await supabase
      .from('subscription_plans')
      .insert({ ...rest, features: {}, price_yearly: rest.price_yearly ?? null })
      .select()
      .single();

    if (error) return badRequest(error.message);
    return NextResponse.json(data, { status: 201 });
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

    const parsed = planSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);
    if (!parsed.data.id) return badRequest('Plan id is required for updates');

    const { id, ...update } = parsed.data;

    const { data, error } = await supabase
      .from('subscription_plans')
      .update({ ...update, price_yearly: update.price_yearly ?? null })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      if (error.code === 'PGRST116') return notFound('Plan not found');
      return badRequest(error.message);
    }
    return NextResponse.json(data);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { supabase } = await requireAdmin();
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    if (!id) return badRequest('Plan id is required');

    const { data: inUse } = await supabase
      .from('subscriptions')
      .select('id')
      .eq('plan_id', id)
      .neq('status', 'cancelled')
      .neq('status', 'expired')
      .limit(1);

    if (inUse && inUse.length > 0) {
      return NextResponse.json(
        { code: 'PLAN_IN_USE', message: 'Plan is assigned to active subscriptions — deactivate it instead' },
        { status: 409 },
      );
    }

    const { error } = await supabase.from('subscription_plans').delete().eq('id', id);
    if (error) return badRequest(error.message);
    return NextResponse.json({ ok: true });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
