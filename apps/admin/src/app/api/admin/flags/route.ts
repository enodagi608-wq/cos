import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  assertAdminJsonRequest,
  assertAdminOrigin,
  requireAdmin,
  requireSuperAdmin,
} from '@/lib/admin/auth';
import { featureFlagCreateSchema, featureFlagSchema } from '@/lib/admin/validators';
import { fromZodError, badRequest } from '@/lib/admin/errors';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const { supabase } = await requireAdmin();
    const { data, error } = await supabase.from('feature_flags').select('*').order('key');
    if (error) return badRequest('Unable to load feature flags');
    return NextResponse.json({ data: data ?? [] });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    assertAdminOrigin(request);
    assertAdminJsonRequest(request);
    const { supabase } = await requireSuperAdmin();

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = featureFlagCreateSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const { data, error } = await supabase
      .from('feature_flags')
      .insert({
        key: parsed.data.key.trim().toLowerCase(),
        label: parsed.data.label.trim(),
        description: parsed.data.description?.trim() || null,
        enabled: parsed.data.enabled,
        rollout_percent: parsed.data.rollout_percent,
      })
      .select()
      .single();

    if (error) return badRequest('Unable to create feature flag');
    return NextResponse.json(data, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    assertAdminOrigin(request);
    assertAdminJsonRequest(request);
    const { supabase } = await requireSuperAdmin();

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

    if (error) return badRequest('Unable to update feature flag');
    return NextResponse.json(data);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    assertAdminOrigin(request);
    const { supabase } = await requireSuperAdmin();

    const url = new URL(request.url);
    let id = url.searchParams.get('id');
    if (!id) {
      const body = (await request.json().catch(() => null)) as { id?: string } | null;
      id = body?.id ?? null;
    }

    const parsedId = z.string().uuid().safeParse(id);
    if (!parsedId.success) return badRequest('Valid feature flag ID is required');

    const { error } = await supabase.from('feature_flags').delete().eq('id', parsedId.data);
    if (error) return badRequest('Unable to delete feature flag');

    return NextResponse.json({ ok: true });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
