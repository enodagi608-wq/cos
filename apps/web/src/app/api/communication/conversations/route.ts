export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { createConversationSchema } from '@/lib/validators/communication';
import { fromZodError, badRequest, notFound } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

export async function GET(request: NextRequest) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();

    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    const page = parseInt(url.searchParams.get('page') || '1');
    const pageSize = parseInt(url.searchParams.get('page_size') || '20');

    let query = supabase
      .from('conversations')
      .select(`
        *,
        patients:patient_id (id, name, phone),
        doctors:doctor_id (id, name),
        last_message:messages(created_at, content)
      `, { count: 'exact' })
      .eq('clinic_id', clinicId)
      .order('created_at', { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);

    if (status) query = query.eq('status', status);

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

    const parsed = createConversationSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const { patient_id, appointment_id } = parsed.data;

    const { data: patient } = await supabase
      .from('patients')
      .select('id')
      .eq('id', patient_id)
      .eq('clinic_id', clinicId)
      .single();
    if (!patient) return notFound('Patient not found');

    const { data: existing } = await supabase
      .from('conversations')
      .select('*')
      .eq('clinic_id', clinicId)
      .eq('patient_id', patient_id)
      .eq('status', 'active')
      .maybeSingle();

    if (existing) return NextResponse.json(existing);

    const { data, error } = await supabase
      .from('conversations')
      .insert({ clinic_id: clinicId, patient_id, appointment_id: appointment_id ?? null, status: 'active' })
      .select()
      .single();

    if (error) return badRequest(error.message);

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'CREATE',
      entity_type: 'conversation',
      entity_id: data.id,
      new_values: { patient_id },
    });

    return NextResponse.json(data, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
