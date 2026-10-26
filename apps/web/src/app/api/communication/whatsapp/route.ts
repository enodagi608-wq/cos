export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { whatsappConfigSchema } from '@/lib/validators/template';
import { fromZodError, badRequest } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

export async function GET() {
  try {
    const { supabase, clinicId } = await requireClinicAccess();

    const { data, error } = await supabase
      .from('whatsapp_config')
      .select('*')
      .eq('clinic_id', clinicId)
      .single();

    if (error && error.code !== 'PGRST116') return badRequest(error.message);

    return NextResponse.json(data ?? { clinic_id: clinicId, is_active: false });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = whatsappConfigSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const updates = { ...parsed.data, updated_at: new Date().toISOString() };

    const { data: existing } = await supabase
      .from('whatsapp_config')
      .select('id')
      .eq('clinic_id', clinicId)
      .maybeSingle();

    let result: { data: unknown; error: unknown };
    if (existing) {
      result = await supabase.from('whatsapp_config').update(updates).eq('id', existing.id).select().single();
    } else {
      result = await supabase.from('whatsapp_config').insert({ clinic_id: clinicId, ...updates }).select().single();
    }

    if (result.error) {
      const message = (result.error as { message?: string } | null)?.message ?? 'Unknown error';
      return badRequest(message);
    }

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'UPDATE',
      entity_type: 'whatsapp_config',
      entity_id: clinicId,
      new_values: { is_active: parsed.data.is_active, phone_number_id: parsed.data.phone_number_id ? '***' : null },
    });

    return NextResponse.json(result.data);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
