export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/auth';
import { featureFlagSchema } from '@/lib/admin/validators';
import { fromZodError, badRequest } from '@/lib/admin/errors';

export async function GET() {
  try {
    const { supabase } = await requireAdmin();
    const { data, error } = await supabase.from('feature_flags').select('*').order('key');
    if (error) return badRequest(error.message);
    return NextResponse.json({ data: data ?? [] });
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

    const parsed = featureFlagSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const { data, error } = await supabase
      .from('feature_flags')
      .update({
        rollout_percent: parsed.data.rollout_percent,
        ...(parsed.data.is_enabled !== undefined ? { enabled: parsed.data.is_enabled } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', parsed.data.id)
      .select()
      .single();

    if (error) return badRequest(error.message);
    return NextResponse.json(data);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
