export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess, parseBody } from '@/lib/api/utils';
import { doctorHolidaySchema } from '@/lib/validators/doctor';
import { fromZodError, notFound, badRequest } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ doctorId: string }> },
) {
  const { doctorId } = await params;
  const { supabase, clinicId } = await requireClinicAccess();

  const { data: doctor } = await supabase
    .from('doctors')
    .select('id')
    .eq('id', doctorId)
    .eq('clinic_id', clinicId)
    .is('deleted_at', null)
    .single();

  if (!doctor) {
    return notFound('Doctor not found');
  }

  const { data: holidays, error } = await supabase
    .from('doctor_holidays')
    .select('*')
    .eq('doctor_id', doctorId)
    .eq('clinic_id', clinicId)
    .order('start_date', { ascending: true });

  if (error) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: error.message }, { status: 500 });
  }

  return NextResponse.json(holidays ?? []);
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ doctorId: string }> },
) {
  const { doctorId } = await params;
  const { supabase, clinicId } = await requireClinicAccess();

  const { data: doctor } = await supabase
    .from('doctors')
    .select('id')
    .eq('id', doctorId)
    .eq('clinic_id', clinicId)
    .is('deleted_at', null)
    .single();

  if (!doctor) {
    return notFound('Doctor not found');
  }

  const body = await parseBody<Record<string, unknown>>(request);
  const parsed = doctorHolidaySchema.safeParse(body);

  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  const { data: holiday, error } = await supabase
    .from('doctor_holidays')
    .insert({ ...parsed.data, doctor_id: doctorId, clinic_id: clinicId })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: error.message }, { status: 500 });
  }

  await writeAuditLog({
    clinic_id: clinicId,
    action: 'CREATE',
    entity_type: 'doctor_holiday',
    entity_id: holiday.id,
    new_values: parsed.data as Record<string, unknown>,
  });

  return NextResponse.json(holiday, { status: 201 });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ doctorId: string }> },
) {
  const { doctorId } = await params;
  const { supabase, clinicId } = await requireClinicAccess();

  const { searchParams } = new URL(request.url);
  const holidayId = searchParams.get('id');

  if (!holidayId) {
    return badRequest('Holiday ID is required');
  }

  const { data: existing } = await supabase
    .from('doctor_holidays')
    .select('*')
    .eq('id', holidayId)
    .eq('doctor_id', doctorId)
    .eq('clinic_id', clinicId)
    .single();

  if (!existing) {
    return notFound('Holiday not found');
  }

  const { error } = await supabase
    .from('doctor_holidays')
    .delete()
    .eq('id', holidayId)
    .eq('doctor_id', doctorId)
    .eq('clinic_id', clinicId);

  if (error) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: error.message }, { status: 500 });
  }

  await writeAuditLog({
    clinic_id: clinicId,
    action: 'DELETE',
    entity_type: 'doctor_holiday',
    entity_id: holidayId,
    old_values: existing,
  });

  return NextResponse.json({ success: true });
}
