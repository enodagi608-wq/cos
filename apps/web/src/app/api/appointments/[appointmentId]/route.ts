export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { assertSameOrigin, assertUuid } from '@/lib/api/security';
import { can, type UserRole } from '@/lib/permissions/roles';
import { updateAppointmentSchema, isValidTransition } from '@/lib/validators/appointment';
import { fromZodError, badRequest, forbidden, notFound } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';
import { getServiceClient } from '@/lib/supabase/service';
import { notifyWaitlistForCancellation } from '@/lib/public/waitlist';
import { notifyPatientOnAppointmentStatusChange } from '@/lib/communication/status-notifications';
import {
  cancelPendingAppointmentReminders,
  scheduleAppointmentReminders,
} from '@/lib/communication/schedule-reminders';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ appointmentId: string }> },
) {
  try {
    const { supabase, clinicId, role } = await requireClinicAccess();
    const { appointmentId } = await params;
    assertUuid(appointmentId, 'appointment ID');

    const appointmentSelect = role === 'receptionist'
      ? `*, doctors:doctor_id (id, name, email, phone, color, specialty_id, license_number), services:service_id (id, name, name_ar, duration_minutes, price, color)`
      : `*, doctors:doctor_id (id, name, email, phone, color, specialty_id, license_number), patients:patient_id (id, name, phone, email, gender, birth_date), services:service_id (id, name, name_ar, duration_minutes, price, color)`;

    const { data, error } = await supabase
      .from('appointments')
      .select(appointmentSelect)
      .eq('id', appointmentId)
      .eq('clinic_id', clinicId)
      .is('deleted_at', null)
      .single();

    if (error || !data) return notFound('Appointment not found');
    let appointment = data as unknown as Record<string, unknown>;

    if (role === 'receptionist') {
      const { data: directory, error: directoryError } = await supabase.rpc('list_reception_patient_directory', {
        p_clinic_id: clinicId,
        p_search: null,
        p_status: 'all',
        p_offset: 0,
        p_limit: 1,
        p_patient_ids: [String(appointment.patient_id)],
      });
      if (directoryError) return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Unable to load patient directory entry' }, { status: 500 });
      appointment = { ...appointment, patients: directory?.data?.[0] ?? null };
    }

    const [{ data: statusHistory }, { data: rescheduleHistory }] = await Promise.all([
      supabase
        .from('appointment_status_history')
        .select('*')
        .eq('appointment_id', appointmentId)
        .order('created_at', { ascending: true }),
      supabase
        .from('appointment_reschedule_history')
        .select('*')
        .eq('appointment_id', appointmentId)
        .order('created_at', { ascending: true }),
    ]);

    const reschedules = rescheduleHistory ?? [];
    const originalStartTime =
      (reschedules[0] as { old_start_time?: string } | undefined)?.old_start_time ??
      (appointment.start_time as string | undefined) ??
      null;

    return NextResponse.json({
      ...appointment,
      status_history: statusHistory ?? [],
      reschedule_history: reschedules,
      original_start_time: originalStartTime,
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ appointmentId: string }> },
) {
  try {
    assertSameOrigin(request);
    const { supabase, clinicId, role, internalUserId } = await requireClinicAccess();
    const { appointmentId } = await params;
    assertUuid(appointmentId, 'appointment ID');

    const perms = can(role as UserRole);
    const canManageAll = perms.manage('appointment');
    const canManageOwn = perms.manage('own_appointment');
    if (!canManageAll && !canManageOwn) {
      return forbidden('You do not have permission to update appointments');
    }

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = updateAppointmentSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const { data: existing } = await supabase
      .from('appointments')
      .select('*')
      .eq('id', appointmentId)
      .eq('clinic_id', clinicId)
      .is('deleted_at', null)
      .single();

    if (!existing) return notFound('Appointment not found');

    if (!canManageAll) {
      if (parsed.data.start_time || parsed.data.end_time || parsed.data.doctor_id) {
        return forbidden('Only clinic reception or managers can reschedule or reassign appointments');
      }
      if (role === 'doctor') {
        const { data: ownDoctor } = await supabase
          .from('doctors')
          .select('id')
          .eq('clinic_id', clinicId)
          .eq('user_id', internalUserId)
          .is('deleted_at', null)
          .maybeSingle();
        if (ownDoctor && ownDoctor.id !== existing.doctor_id) {
          return forbidden('Doctors can only update their own appointments');
        }
      }
    }

    if (parsed.data.status && parsed.data.status !== existing.status) {
      if (!isValidTransition(existing.status, parsed.data.status)) {
        return badRequest(`Cannot transition from '${existing.status}' to '${parsed.data.status}'`);
      }

      if (parsed.data.status === 'cancelled' && !parsed.data.cancellation_reason) {
        return badRequest('Cancellation reason is required');
      }
    }

    const updateData: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(parsed.data)) {
      if (value !== undefined) {
        updateData[key] = value;
      }
    }

    if (Object.keys(updateData).length === 0) return badRequest('No fields to update');

    updateData.updated_at = new Date().toISOString();

    const { data: updated, error } = await supabase
      .from('appointments')
      .update(updateData)
      .eq('id', appointmentId)
      .eq('clinic_id', clinicId)
      .select()
      .single();

    if (error) return badRequest('Unable to update appointment');

    const statusChanged = Boolean(parsed.data.status && parsed.data.status !== existing.status);
    const timeChanged = Boolean(
      parsed.data.start_time &&
        new Date(parsed.data.start_time).getTime() !== new Date(existing.start_time).getTime(),
    );

    if (statusChanged || timeChanged) {
      const serviceClient = getServiceClient();
      const targetStatus = statusChanged ? parsed.data.status! : 'rescheduled';
      const sourceStatus = statusChanged
        ? existing.status
        : existing.status === 'rescheduled'
          ? null
          : existing.status;

      try {
        await notifyPatientOnAppointmentStatusChange(serviceClient, {
          clinicId,
          appointmentId,
          fromStatus: sourceStatus,
          toStatus: targetStatus,
          startTime: updated.start_time ?? existing.start_time,
          patientId: existing.patient_id,
          doctorId: updated.doctor_id ?? existing.doctor_id,
          serviceId: updated.service_id ?? existing.service_id,
          appointmentNumber: updated.appointment_number ?? existing.appointment_number,
          cancellationReason: parsed.data.cancellation_reason ?? null,
        });
      } catch {
        // Patient SMS alerts must never block the appointment status update.
      }

      try {
        const nextStatus = updated.status ?? existing.status;
        if (timeChanged || nextStatus === 'cancelled' || nextStatus === 'completed' || nextStatus === 'no_show') {
          await cancelPendingAppointmentReminders(
            serviceClient,
            clinicId,
            appointmentId,
            timeChanged ? 'Appointment rescheduled' : `Status changed to ${nextStatus}`,
          );
        }
        if (nextStatus === 'pending' || nextStatus === 'confirmed') {
          await scheduleAppointmentReminders(serviceClient, {
            clinicId,
            appointmentId,
            patientId: existing.patient_id,
            startTime: updated.start_time ?? existing.start_time,
            status: nextStatus,
          });
        }
      } catch {
        // Reminder sync must never block the appointment status update.
      }

      if (statusChanged && parsed.data.status === 'cancelled') {
        try {
          await notifyWaitlistForCancellation(serviceClient, {
            id: appointmentId,
            clinic_id: clinicId,
            doctor_id: existing.doctor_id,
            patient_id: existing.patient_id,
            service_id: existing.service_id,
            start_time: existing.start_time,
          });
        } catch {
          // Waitlist notifications must never break the cancellation flow.
        }
      }
    }

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'UPDATE',
      entity_type: 'appointment',
      entity_id: appointmentId,
      old_values: existing,
      new_values: updateData,
    });

    return NextResponse.json(updated);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ appointmentId: string }> },
) {
  try {
    assertSameOrigin(request);
    const { supabase, clinicId, user, role } = await requireClinicAccess();
    const { appointmentId } = await params;
    assertUuid(appointmentId, 'appointment ID');

    if (!can(role as UserRole).manage('appointment')) {
      return forbidden('Only authorized clinic staff can delete appointments');
    }

    const { data: existing } = await supabase
      .from('appointments')
      .select('id, status')
      .eq('id', appointmentId)
      .eq('clinic_id', clinicId)
      .is('deleted_at', null)
      .single();

    if (!existing) return notFound('Appointment not found');

    const { error } = await supabase
      .from('appointments')
      .update({
        deleted_at: new Date().toISOString(),
        deleted_by: user.id,
        deletion_reason: 'Manual deletion',
      })
      .eq('id', appointmentId)
      .eq('clinic_id', clinicId);

    if (error) return badRequest('Unable to delete appointment');

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'DELETE',
      entity_type: 'appointment',
      entity_id: appointmentId,
      old_values: { id: appointmentId, status: existing.status },
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
