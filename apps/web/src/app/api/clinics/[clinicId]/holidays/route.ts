export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess, parseBody } from '@/lib/api/utils';
import { holidaySchema } from '@/lib/validators/clinic';
import { fromZodError, badRequest, forbidden } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ clinicId: string }> },
) {
  const { clinicId } = await params;
  const { supabase } = await requireClinicAccess(clinicId);

  const { data: holidays, error } = await supabase
    .from('holidays')
    .select('*')
    .is('doctor_id', null)
    .eq('clinic_id', clinicId)
    .order('date', { ascending: true });

  if (error) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: error.message }, { status: 500 });
  }

  return NextResponse.json(holidays ?? []);
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ clinicId: string }> },
) {
  const { clinicId } = await params;
  const { supabase, role } = await requireClinicAccess(clinicId);

  if (role !== 'owner' && role !== 'manager') {
    return forbidden('Only owner or manager can manage holidays');
  }

  const body = await parseBody<Record<string, unknown>>(request);
  const parsed = holidaySchema.safeParse(body);

  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  const { data: holiday, error } = await supabase
    .from('holidays')
    .insert({
      clinic_id: clinicId,
      doctor_id: null,
      name: parsed.data.name,
      date: parsed.data.date,
      is_recurring: parsed.data.is_recurring,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: error.message }, { status: 500 });
  }

  await writeAuditLog({
    clinic_id: clinicId,
    action: 'CREATE',
    entity_type: 'holiday',
    entity_id: holiday.id,
    new_values: parsed.data as Record<string, unknown>,
  });

  return NextResponse.json(holiday, { status: 201 });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ clinicId: string }> },
) {
  const { clinicId } = await params;
  const { supabase, role } = await requireClinicAccess(clinicId);

  if (role !== 'owner' && role !== 'manager') {
    return forbidden('Only owner or manager can manage holidays');
  }

  const { searchParams } = new URL(request.url);
  const holidayId = searchParams.get('id');

  if (!holidayId) {
    return badRequest('Holiday ID is required');
  }

  const { data: existingHoliday } = await supabase
    .from('holidays')
    .select('*')
    .eq('id', holidayId)
    .eq('clinic_id', clinicId)
    .single();

  if (!existingHoliday) {
    return NextResponse.json({ code: 'NOT_FOUND', message: 'Holiday not found' }, { status: 404 });
  }

  const { error } = await supabase
    .from('holidays')
    .delete()
    .eq('id', holidayId)
    .eq('clinic_id', clinicId);

  if (error) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: error.message }, { status: 500 });
  }

  await writeAuditLog({
    clinic_id: clinicId,
    action: 'DELETE',
    entity_type: 'holiday',
    entity_id: holidayId,
    old_values: existingHoliday,
  });

  return NextResponse.json({ success: true });
}
