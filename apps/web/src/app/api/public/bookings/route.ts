import { NextRequest, NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase/service';
import { publicBookingSchema } from '@/lib/validators/public-booking';
import { fromZodError, badRequest, internalError, conflict, notFound } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { assertJsonRequest, assertSameOrigin, assertHoneypotEmpty } from '@/lib/api/security';
import { hashIp, resolvePublicClinic, resolveBookingEntities, findOrCreatePatient } from '@/lib/public/booking';
import { getClientIp } from '@/lib/api/utils';
import { notifyPatientOnBookingConfirmation } from '@/lib/communication/status-notifications';
import { scheduleAppointmentReminders } from '@/lib/communication/schedule-reminders';
import { enforceQuota, trackUsage, QuotaExceededError } from '@/lib/billing/enforce';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'public-booking', 10, 60_000);
    assertJsonRequest(request);
    assertSameOrigin(request);

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');
    assertHoneypotEmpty(body as Record<string, unknown>);

    const parsed = publicBookingSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const supabase = getServiceClient();
    const ipHash = hashIp(getClientIp(request));

    // 1. Resolve clinic (published + active)
    const clinic = await resolvePublicClinic(supabase, parsed.data.clinic_slug);
    if (!clinic) return notFound('Clinic not found');

    // 2. Resolve entities (doctor + service + doctor-service link)
    const entities = await resolveBookingEntities(supabase, {
      clinicId: clinic.id,
      doctorId: parsed.data.doctor_id,
      serviceId: parsed.data.service_id,
    });
    if (!entities) return badRequest('Doctor or service is not available for online booking');

    try {
      await enforceQuota(clinic.id, 'appointments_per_month');
    } catch (quotaError) {
      if (quotaError instanceof QuotaExceededError) {
        return NextResponse.json(
          {
            code: 'QUOTA_EXCEEDED',
            message: 'This clinic has reached its monthly online booking limit.',
          },
          { status: 403 },
        );
      }
      throw quotaError;
    }

    // 3. Find or create the patient record
    const { id: patientId } = await findOrCreatePatient(supabase, clinic.id, parsed.data.patient);

    // 4. Record funnel event (non-fatal)
    await supabase.from('booking_events').insert({
      clinic_id: clinic.id,
      event_type: 'booking_submitted',
      event_data: { doctor_id: parsed.data.doctor_id, service_id: parsed.data.service_id, date: parsed.data.date },
      ip_hash: ipHash,
    });

    // 5. Atomic booking: idempotency + appointment insert in one DB transaction.
    //    Concurrent requests with the same idempotency key return the existing appointment.
    const start = new Date(parsed.data.start_time);
    const end = new Date(start.getTime() + entities.service.duration_minutes * 60 * 1000);

    const { data: result, error: rpcError } = await supabase
      .rpc('create_public_booking_atomic', {
        p_clinic_id: clinic.id,
        p_doctor_id: parsed.data.doctor_id,
        p_service_id: parsed.data.service_id,
        p_patient_id: patientId,
        p_start_time: start.toISOString(),
        p_end_time: end.toISOString(),
        p_notes: parsed.data.patient.notes || null,
        p_source: 'online_booking',
        p_idempotency_key: parsed.data.idempotency_key,
        p_ip_hash: ipHash,
      })
      .single();

    const booking = result as {
      appointment_id: string;
      appointment_number: string;
      status: string;
      start_time: string;
      end_time: string;
      confirmation_token: string;
      patient_id: string;
      created: boolean;
    } | null;

    if (!booking) {
      const message = rpcError?.message ?? 'UNKNOWN';
      await supabase.from('booking_events').insert({
        clinic_id: clinic.id,
        event_type: 'booking_failed',
        event_data: { reason: message },
        ip_hash: ipHash,
      });

      if (message.includes('SERVICE_NOT_AVAILABLE')) {
        return badRequest('Doctor or service is not available for online booking');
      }
      if (message.includes('SLOT_UNAVAILABLE')) {
        return conflict('This slot is no longer available. Please pick another time.');
      }
      return internalError();
    }

    await supabase.from('booking_events').insert({
      clinic_id: clinic.id,
      event_type: 'booking_confirmed',
      event_data: { appointment_number: booking.appointment_number },
      ip_hash: ipHash,
    });

    if (booking.created) {
      await trackUsage(clinic.id, 'appointments').catch(() => undefined);
      try {
        await notifyPatientOnBookingConfirmation(supabase, {
          clinicId: clinic.id,
          appointmentId: booking.appointment_id,
          startTime: booking.start_time,
          patientId: booking.patient_id,
          doctorId: parsed.data.doctor_id,
          serviceId: parsed.data.service_id,
          appointmentNumber: booking.appointment_number,
        });
      } catch {
        // Patient WhatsApp/SMS alerts must never block online booking confirmation.
      }
    }

    if (booking.created && (booking.status === 'pending' || booking.status === 'confirmed')) {
      try {
        await scheduleAppointmentReminders(supabase, {
          clinicId: clinic.id,
          appointmentId: booking.appointment_id,
          patientId: booking.patient_id,
          startTime: booking.start_time,
          status: booking.status,
        });
      } catch {
        // Reminder scheduling is best-effort and must not block booking confirmation.
      }
    }

    return NextResponse.json({
      data: {
        appointment: {
          id: booking.appointment_id,
          appointment_number: booking.appointment_number,
          status: booking.status,
          start_time: booking.start_time,
          end_time: booking.end_time,
          confirmation_token: booking.confirmation_token,
        },
        patient: { id: booking.patient_id },
        created: booking.created,
      },
    }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}