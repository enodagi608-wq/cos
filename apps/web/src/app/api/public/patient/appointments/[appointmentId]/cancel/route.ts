import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getServiceClient } from '@/lib/supabase/service';
import { patientCancelSchema } from '@/lib/validators/public-booking';
import { fromZodError, unauthorized, badRequest, notFound, forbidden, internalError } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { assertJsonRequest, assertSameOrigin } from '@/lib/api/security';
import { notifyWaitlistForCancellation } from '@/lib/public/waitlist';
import { notifyPatientOnAppointmentStatusChange } from '@/lib/communication/status-notifications';
import { cancelPendingAppointmentReminders } from '@/lib/communication/schedule-reminders';

export const runtime = 'nodejs';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ appointmentId: string }> },
) {
  try {
    rateLimitOrThrow(request, 'patient-cancel', 10, 60_000);
    assertJsonRequest(request);
    assertSameOrigin(request);

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = patientCancelSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return unauthorized('Not signed in');

    const { appointmentId } = await params;

    const { data: appointment, error: fetchError } = await supabase
      .from('appointments')
      .select('*')
      .eq('id', appointmentId)
      .is('deleted_at', null)
      .maybeSingle();

    if (fetchError) return internalError(fetchError.message);
    if (!appointment) return notFound('Appointment not found');
    if (appointment.status !== 'pending' && appointment.status !== 'confirmed') {
      return badRequest('This appointment can no longer be cancelled online');
    }

    const { data: clinic } = await supabase
      .from('clinics')
      .select('cancellation_window_minutes')
      .eq('id', appointment.clinic_id)
      .maybeSingle();

    const windowMinutes = clinic?.cancellation_window_minutes ?? 120;
    const startTime = new Date(appointment.start_time).getTime();
    if (startTime - Date.now() < windowMinutes * 60 * 1000) {
      return forbidden(`Cancellation is only allowed up to ${windowMinutes} minutes before the appointment. Please contact the clinic.`);
    }

    const nowIso = new Date().toISOString();

    const { error: updateError } = await supabase
      .from('appointments')
      .update({
        status: 'cancelled',
        cancellation_reason: parsed.data.reason,
        cancelled_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', appointmentId);

    if (updateError) return internalError(updateError.message);

    const serviceClient = getServiceClient();

    try {
      await cancelPendingAppointmentReminders(serviceClient, appointment.clinic_id, appointmentId, 'Cancelled by patient');
      await notifyPatientOnAppointmentStatusChange(serviceClient, {
        clinicId: appointment.clinic_id,
        appointmentId,
        fromStatus: appointment.status,
        toStatus: 'cancelled',
        startTime: appointment.start_time,
        patientId: appointment.patient_id,
        doctorId: appointment.doctor_id,
        serviceId: appointment.service_id,
        appointmentNumber: appointment.appointment_number ?? null,
        cancellationReason: parsed.data.reason,
      });
    } catch {
      // Non-fatal.
    }

    // Notify waitlisted patients when the slot opens up.
    try {
      await notifyWaitlistForCancellation(serviceClient, {
        id: appointmentId,
        clinic_id: appointment.clinic_id,
        doctor_id: appointment.doctor_id,
        patient_id: appointment.patient_id,
        service_id: appointment.service_id,
        start_time: appointment.start_time,
      });
    } catch {
      // Non-fatal.
    }

    return NextResponse.json({ data: { cancelled: true, appointment_id: appointmentId } });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
