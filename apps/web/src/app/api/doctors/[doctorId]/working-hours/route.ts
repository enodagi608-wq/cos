export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess, parseBody } from '@/lib/api/utils';
import { doctorWorkingHoursSchema } from '@/lib/validators/doctor';
import { fromZodError, notFound, badRequest } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';
import { z } from 'zod';

const bulkDoctorWorkingHoursSchema = z.object({
  workingHours: z.array(doctorWorkingHoursSchema),
});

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

  const { data: workingHours, error } = await supabase
    .from('doctor_working_hours')
    .select('*')
    .eq('doctor_id', doctorId)
    .eq('clinic_id', clinicId)
    .order('day_of_week', { ascending: true });

  if (error) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: error.message }, { status: 500 });
  }

  return NextResponse.json(workingHours ?? []);
}

export async function PUT(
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
  const parsed = bulkDoctorWorkingHoursSchema.safeParse(body);

  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  if (parsed.data.workingHours.length === 0) {
    return badRequest('At least one working hour entry is required');
  }

  const { data: oldHours } = await supabase
    .from('doctor_working_hours')
    .select('*')
    .eq('doctor_id', doctorId)
    .eq('clinic_id', clinicId);

  const { error: deleteError } = await supabase
    .from('doctor_working_hours')
    .delete()
    .eq('doctor_id', doctorId)
    .eq('clinic_id', clinicId);

  if (deleteError) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: deleteError.message }, { status: 500 });
  }

  const rows = parsed.data.workingHours.map((wh) => ({
    doctor_id: doctorId,
    clinic_id: clinicId,
    day_of_week: wh.day_of_week,
    start_time: wh.start_time,
    end_time: wh.end_time,
    is_active: wh.is_active,
  }));

  const { data: insertedHours, error: insertError } = await supabase
    .from('doctor_working_hours')
    .insert(rows)
    .select()
    .order('day_of_week', { ascending: true });

  if (insertError) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: insertError.message }, { status: 500 });
  }

  await writeAuditLog({
    clinic_id: clinicId,
    action: 'UPDATE',
    entity_type: 'doctor_working_hours',
    entity_id: doctorId,
    old_values: { workingHours: oldHours ?? [] },
    new_values: { workingHours: parsed.data.workingHours },
  });

  return NextResponse.json(insertedHours);
}
