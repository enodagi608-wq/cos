export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { waitlistSchema } from '@/lib/validators/appointment';
import { fromZodError, badRequest, notFound } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

export async function GET(request: NextRequest) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();

    const url = new URL(request.url);
    const doctorId = url.searchParams.get('doctor_id');
    const status = url.searchParams.get('status') || 'waiting';
    const page = parseInt(url.searchParams.get('page') || '1');
    const pageSize = parseInt(url.searchParams.get('page_size') || '20');

    let query = supabase
      .from('waitlist')
      .select(`
        *,
        doctors:doctor_id (id, name, color),
        patients:patient_id (id, name, phone),
        services:service_id (id, name, name_ar, duration_minutes)
      `, { count: 'exact' })
      .eq('clinic_id', clinicId)
      .eq('status', status)
      .order('created_at', { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);

    if (doctorId) query = query.eq('doctor_id', doctorId);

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

    const parsed = waitlistSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const { doctor_id, patient_id, service_id, requested_date, priority } = parsed.data;

    const { data, error } = await supabase
      .from('waitlist')
      .insert({
        clinic_id: clinicId,
        doctor_id,
        patient_id,
        service_id,
        requested_date,
        priority,
        status: 'waiting',
      })
      .select()
      .single();

    if (error) return badRequest(error.message);

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'CREATE',
      entity_type: 'waitlist',
      entity_id: data.id,
      new_values: parsed.data,
    });

    return NextResponse.json(data, { status: 201 });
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

    const { id, status } = body;
    if (!id || !status) return badRequest('id and status are required');

    const { data: existing } = await supabase
      .from('waitlist')
      .select('*')
      .eq('id', id)
      .eq('clinic_id', clinicId)
      .single();

    if (!existing) return notFound('Waitlist entry not found');

    const { data, error } = await supabase
      .from('waitlist')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();

    if (error) return badRequest(error.message);

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'UPDATE',
      entity_type: 'waitlist',
      entity_id: id,
      old_values: { status: existing.status },
      new_values: { status },
    });

    return NextResponse.json(data);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();

    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    if (!id) return badRequest('id query param is required');

    const { data: existing } = await supabase
      .from('waitlist')
      .select('id')
      .eq('id', id)
      .eq('clinic_id', clinicId)
      .single();

    if (!existing) return notFound('Waitlist entry not found');

    const { error } = await supabase
      .from('waitlist')
      .update({
        status: 'removed',
      })
      .eq('id', id);

    if (error) return badRequest(error.message);

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'DELETE',
      entity_type: 'waitlist',
      entity_id: id,
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
