export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess, parseBody } from '@/lib/api/utils';
import { assertSameOrigin, assertUuid } from '@/lib/api/security';
import { can, type UserRole } from '@/lib/permissions/roles';
import { doctorWorkingHoursSchema } from '@/lib/validators/doctor';
import { fromZodError, notFound, badRequest, forbidden, internalError } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';
import { z } from 'zod';

const bulkDoctorWorkingHoursSchema = z.object({
  workingHours: z.array(doctorWorkingHoursSchema).max(21),
});

function canMutateDoctorSchedule(
  role: UserRole,
  doctorUserId: string | null | undefined,
  internalUserId: string,
): boolean {
  const perms = can(role);
  if (perms.manage('schedule') || perms.manage('doctor')) return true;
  if (perms.manage('own_schedule') && doctorUserId && doctorUserId === internalUserId) return true;
  return false;
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ doctorId: string }> },
) {
  try {
    const { doctorId } = await params;
    assertUuid(doctorId, 'doctor ID');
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
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to load working hours' }, { status: 500 });
    }

    return NextResponse.json(workingHours ?? []);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ doctorId: string }> },
) {
  try {
    assertSameOrigin(request);
    const { doctorId } = await params;
    assertUuid(doctorId, 'doctor ID');
    const { supabase, clinicId, role, internalUserId } = await requireClinicAccess();

    const { data: doctor } = await supabase
      .from('doctors')
      .select('id, user_id')
      .eq('id', doctorId)
      .eq('clinic_id', clinicId)
      .is('deleted_at', null)
      .single();

    if (!doctor) {
      return notFound('Doctor not found');
    }

    if (!canMutateDoctorSchedule(role as UserRole, doctor.user_id, internalUserId)) {
      return forbidden('You do not have permission to update this doctor schedule');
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
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to update working hours' }, { status: 500 });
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
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to save working hours' }, { status: 500 });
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
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
