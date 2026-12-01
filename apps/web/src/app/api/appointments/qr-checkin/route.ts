export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireClinicAccess } from '@/lib/api/utils';
import { assertJsonRequest, assertSameOrigin } from '@/lib/api/security';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { can, type UserRole } from '@/lib/permissions/roles';
import { badRequest, conflict, forbidden, fromZodError, notFound } from '@/lib/api/errors';
import { parseQrCheckinPayload } from '@/lib/appointments/qr-checkin';
import { writeAuditLog } from '@/lib/audit';
import { getServiceClient } from '@/lib/supabase/service';
import { notifyPatientOnAppointmentStatusChange } from '@/lib/communication/status-notifications';

const qrCheckinSchema = z.object({
  qr_payload: z.string().trim().min(4, 'QR code or token is required').max(1024),
}).strict();

const ALREADY_CHECKED_IN_STATUSES = new Set(['checked_in', 'waiting', 'in_progress']);
const NON_CHECKIN_STATUSES = new Set(['cancelled', 'no_show', 'completed', 'rescheduled']);

export async function POST(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'appointments-qr-checkin', 60, 60_000);
    assertSameOrigin(request);
    assertJsonRequest(request);

    const { supabase, clinicId, role, internalUserId } = await requireClinicAccess();

    if (!can(role as UserRole).manage('appointment')) {
      return forbidden('Only authorized reception or management staff can check in appointments');
    }

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsedInput = qrCheckinSchema.safeParse(body);
    if (!parsedInput.success) return fromZodError(parsedInput.error);

    const parsedQr = parseQrCheckinPayload(parsedInput.data.qr_payload);
    if (!parsedQr) {
      return badRequest('Invalid appointment QR code, confirmation token, or appointment number');
    }

    const baseSelect =
      role === 'receptionist'
        ? `*, doctors:doctor_id (id, name, color), services:service_id (id, name, name_ar, duration_minutes)`
        : `*, doctors:doctor_id (id, name, color), patients:patient_id (id, name, phone, gender), services:service_id (id, name, name_ar, duration_minutes)`;

    let query = supabase
      .from('appointments')
      .select(baseSelect)
      .eq('clinic_id', clinicId)
      .is('deleted_at', null);

    if (parsedQr.type === 'token') {
      query = query.eq('confirmation_token', parsedQr.value);
    } else if (parsedQr.type === 'appointment_number') {
      query = query.eq('appointment_number', parsedQr.value);
    } else {
      query = query.eq('id', parsedQr.value);
    }

    const { data: found, error: findError } = await query.maybeSingle();
    if (findError || !found) {
      return notFound('No matching appointment found for this clinic');
    }

    let appointment = found as unknown as Record<string, unknown>;

    if (role === 'receptionist') {
      const { data: directory, error: directoryError } = await supabase.rpc('list_reception_patient_directory', {
        p_clinic_id: clinicId,
        p_search: null,
        p_status: 'all',
        p_offset: 0,
        p_limit: 1,
        p_patient_ids: [String(appointment.patient_id)],
      });
      if (directoryError) {
        return NextResponse.json(
          { code: 'INTERNAL_ERROR', message: 'Unable to load patient details' },
          { status: 500 },
        );
      }
      appointment = {
        ...appointment,
        patients: (directory as { data?: unknown[] } | null)?.data?.[0] ?? null,
      };
    }

    const currentStatus = String(appointment.status ?? '');
    if (NON_CHECKIN_STATUSES.has(currentStatus)) {
      return conflict(`Cannot check in appointment with status '${currentStatus}'`);
    }

    if (ALREADY_CHECKED_IN_STATUSES.has(currentStatus)) {
      return NextResponse.json({
        already_checked_in: true,
        appointment,
      });
    }

    if (currentStatus !== 'pending' && currentStatus !== 'confirmed') {
      return conflict(`Appointment status '${currentStatus}' cannot transition to checked_in`);
    }

    const appointmentId = String(appointment.id);
    const nowIso = new Date().toISOString();

    if (currentStatus === 'pending') {
      const { error: confirmErr } = await supabase
        .from('appointments')
        .update({ status: 'confirmed', updated_at: nowIso })
        .eq('id', appointmentId)
        .eq('clinic_id', clinicId);

      if (confirmErr) {
        return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to confirm appointment' }, { status: 500 });
      }

      await supabase.from('appointment_status_history').insert({
        appointment_id: appointmentId,
        from_status: 'pending',
        to_status: 'confirmed',
        changed_by: internalUserId ?? null,
      });
    }

    const { data: updated, error: updateError } = await supabase
      .from('appointments')
      .update({ status: 'checked_in', updated_at: nowIso })
      .eq('id', appointmentId)
      .eq('clinic_id', clinicId)
      .select()
      .single();

    if (updateError || !updated) {
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to check in appointment' }, { status: 500 });
    }

    await supabase.from('appointment_status_history').insert({
      appointment_id: appointmentId,
      from_status: currentStatus === 'pending' ? 'confirmed' : currentStatus,
      to_status: 'checked_in',
      changed_by: internalUserId ?? null,
    });

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'UPDATE',
      entity_type: 'appointment',
      entity_id: appointmentId,
      old_values: { status: currentStatus },
      new_values: { status: 'checked_in', via: 'qr_scan', match_type: parsedQr.type },
    });

    try {
      await notifyPatientOnAppointmentStatusChange(getServiceClient(), {
        clinicId,
        appointmentId,
        fromStatus: currentStatus,
        toStatus: 'checked_in',
        startTime: String(appointment.start_time),
        patientId: String(appointment.patient_id),
        doctorId: String(appointment.doctor_id),
        serviceId: String(appointment.service_id),
        appointmentNumber: appointment.appointment_number ? String(appointment.appointment_number) : null,
      });
    } catch {
      // Patient SMS alerts must never block QR check-in completion.
    }

    return NextResponse.json({
      already_checked_in: false,
      appointment: {
        ...appointment,
        status: 'checked_in',
        updated_at: updated.updated_at ?? nowIso,
      },
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
