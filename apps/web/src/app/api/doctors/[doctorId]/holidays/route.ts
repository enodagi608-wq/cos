export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess, parseBody } from '@/lib/api/utils';
import { assertSameOrigin, assertUuid } from '@/lib/api/security';
import { can, type UserRole } from '@/lib/permissions/roles';
import { doctorHolidaySchema } from '@/lib/validators/doctor';
import { fromZodError, notFound, badRequest, forbidden, internalError } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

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

    const { data: holidays, error } = await supabase
      .from('doctor_holidays')
      .select('*')
      .eq('doctor_id', doctorId)
      .eq('clinic_id', clinicId)
      .order('start_date', { ascending: true });

    if (error) {
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to load doctor holidays' }, { status: 500 });
    }

    return NextResponse.json(holidays ?? []);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

export async function POST(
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
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to create holiday' }, { status: 500 });
    }

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'CREATE',
      entity_type: 'doctor_holiday',
      entity_id: holiday.id,
      new_values: parsed.data as Record<string, unknown>,
    });

    return NextResponse.json(holiday, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

export async function DELETE(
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

    const { searchParams } = new URL(request.url);
    const holidayId = searchParams.get('id');

    if (!holidayId) {
      return badRequest('Holiday ID is required');
    }
    assertUuid(holidayId, 'holiday ID');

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
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to delete holiday' }, { status: 500 });
    }

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'DELETE',
      entity_type: 'doctor_holiday',
      entity_id: holidayId,
      old_values: existing,
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
