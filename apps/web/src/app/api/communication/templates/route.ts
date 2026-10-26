export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { templateSchema } from '@/lib/validators/template';
import { fromZodError, badRequest } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

export async function GET(request: NextRequest) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();

    const url = new URL(request.url);
    const channel = url.searchParams.get('channel');
    const page = parseInt(url.searchParams.get('page') || '1');
    const pageSize = parseInt(url.searchParams.get('page_size') || '50');

    let query = supabase
      .from('notification_templates')
      .select('*', { count: 'exact' })
        .eq('clinic_id', clinicId)
      .order('channel', { ascending: true })
      .order('code', { ascending: true })
      .range((page - 1) * pageSize, page * pageSize - 1);

    if (channel) query = query.eq('channel', channel);

    const { data, count, error } = await query;
    if (error) return badRequest(error.message);

    return NextResponse.json({ data: data ?? [], total: count ?? 0, page, page_size: pageSize });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = templateSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const { code, channel, subject, body: templateBody, variables, is_active } = parsed.data;

    const { data: existing } = await supabase
      .from('notification_templates')
      .select('id')
      .eq('clinic_id', clinicId)
      .eq('code', code)
      .eq('channel', channel)
      .maybeSingle();

    if (existing) return badRequest('A template with this code and channel already exists');

    const { data, error } = await supabase
      .from('notification_templates')
      .insert({
        clinic_id: clinicId,
        code,
        channel,
        subject: subject ?? null,
        body: templateBody,
        variables: variables ?? [],
        is_active: is_active ?? true,
      })
      .select()
      .single();

    if (error) return badRequest(error.message);

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'CREATE',
      entity_type: 'notification_template',
      entity_id: data.id,
      new_values: { code, channel, is_active },
    });

    return NextResponse.json(data, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
