export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess, parseBody } from '@/lib/api/utils';
import { assertSameOrigin, assertUuid } from '@/lib/api/security';
import { can, type UserRole } from '@/lib/permissions/roles';
import { doctorBreakSchema } from '@/lib/validators/doctor';
import { fromZodError, notFound, badRequest, forbidden, internalError } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';
import { z } from 'zod';

const bulkDoctorBreaksSchema = z.object({
  breaks: z.array(doctorBreakSchema).max(50),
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

    const { data: breaks, error } = await supabase
      .from('doctor_breaks')
      .select('*')
      .eq('doctor_id', doctorId)
      .eq('clinic_id', clinicId)
      .order('day_of_week', { ascending: true })
      .order('start_time', { ascending: true });

    if (error) {
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to load doctor breaks' }, { status: 500 });
    }

    return NextResponse.json(breaks ?? []);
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
    const parsed = doctorBreakSchema.safeParse(body);

    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const { data: breakRecord, error } = await supabase
      .from('doctor_breaks')
      .insert({ ...parsed.data, doctor_id: doctorId, clinic_id: clinicId })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to create break' }, { status: 500 });
    }

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'CREATE',
      entity_type: 'doctor_break',
      entity_id: breakRecord.id,
      new_values: parsed.data as Record<string, unknown>,
    });

    return NextResponse.json(breakRecord, { status: 201 });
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
    const parsed = bulkDoctorBreaksSchema.safeParse(body);

    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const { data: oldBreaks } = await supabase
      .from('doctor_breaks')
      .select('*')
      .eq('doctor_id', doctorId)
      .eq('clinic_id', clinicId);

    const { error: deleteError } = await supabase
      .from('doctor_breaks')
      .delete()
      .eq('doctor_id', doctorId)
      .eq('clinic_id', clinicId);

    if (deleteError) {
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to update breaks' }, { status: 500 });
    }

    const rows = parsed.data.breaks.map((b) => ({
      doctor_id: doctorId,
      clinic_id: clinicId,
      day_of_week: b.day_of_week,
      start_time: b.start_time,
      end_time: b.end_time,
      reason: b.reason ?? null,
    }));

    const { data: insertedBreaks, error: insertError } = await supabase
      .from('doctor_breaks')
      .insert(rows)
      .select();

    if (insertError) {
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to save breaks' }, { status: 500 });
    }

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'UPDATE',
      entity_type: 'doctor_breaks',
      entity_id: doctorId,
      old_values: { breaks: oldBreaks ?? [] },
      new_values: { breaks: parsed.data.breaks },
    });

    return NextResponse.json(insertedBreaks);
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
    const breakId = searchParams.get('id');

    if (!breakId) {
      return badRequest('Break ID is required');
    }
    assertUuid(breakId, 'break ID');

    const { data: existing } = await supabase
      .from('doctor_breaks')
      .select('*')
      .eq('id', breakId)
      .eq('doctor_id', doctorId)
      .eq('clinic_id', clinicId)
      .single();

    if (!existing) {
      return notFound('Break not found');
    }

    const { error } = await supabase
      .from('doctor_breaks')
      .delete()
      .eq('id', breakId)
      .eq('doctor_id', doctorId)
      .eq('clinic_id', clinicId);

    if (error) {
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to delete break' }, { status: 500 });
    }

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'DELETE',
      entity_type: 'doctor_break',
      entity_id: breakId,
      old_values: existing,
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
