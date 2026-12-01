import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getServiceClient } from '@/lib/supabase/service';
import { patientRescheduleSchema } from '@/lib/validators/public-booking';
import { fromZodError, unauthorized, badRequest, notFound, conflict, internalError } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { assertJsonRequest, assertSameOrigin } from '@/lib/api/security';
import { verifySlotAvailability } from '@/lib/public/booking';
import { notifyPatientOnAppointmentStatusChange } from '@/lib/communication/status-notifications';
import {
  cancelPendingAppointmentReminders,
  scheduleAppointmentReminders,
} from '@/lib/communication/schedule-reminders';

export const runtime = 'nodejs';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ appointmentId: string }> },
) {
  try {
    rateLimitOrThrow(request, 'patient-reschedule', 10, 60_000);
    assertJsonRequest(request);
    assertSameOrigin(request);

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = patientRescheduleSchema.safeParse(body);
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
      return badRequest('This appointment can no longer be rescheduled online');
    }

    const serviceClient = getServiceClient();

    const { data: service } = await serviceClient
      .from('services')
      .select('id, duration_minutes, before_buffer, after_buffer')
      .eq('id', appointment.service_id)
      .maybeSingle();

    if (!service) return internalError('Service not found');

    const slotAvailable = await verifySlotAvailability(
      serviceClient,
      {
        clinicId: appointment.clinic_id,
        doctorId: appointment.doctor_id,
        serviceId: appointment.service_id,
        date: parsed.data.date,
        startTime: parsed.data.start_time,
      },
      {
        duration_minutes: service.duration_minutes,
        before_buffer: service.before_buffer ?? 0,
        after_buffer: service.after_buffer ?? 0,
        preparation_minutes: 0,
        cleaning_minutes: 0,
      },
    );

    if (!slotAvailable) return conflict('This slot is no longer available. Please pick another time.');

    const start = new Date(parsed.data.start_time);
    const end = new Date(start.getTime() + service.duration_minutes * 60 * 1000);
    const nowIso = new Date().toISOString();

    const { error: updateError } = await supabase
      .from('appointments')
      .update({
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        updated_at: nowIso,
      })
      .eq('id', appointmentId);

    if (updateError) return internalError(updateError.message);

    try {
      await notifyPatientOnAppointmentStatusChange(serviceClient, {
        clinicId: appointment.clinic_id,
        appointmentId,
        fromStatus: appointment.status,
        toStatus: 'rescheduled',
        startTime: start.toISOString(),
        patientId: appointment.patient_id,
        doctorId: appointment.doctor_id,
        serviceId: appointment.service_id,
        appointmentNumber: appointment.appointment_number ?? null,
      });
      await cancelPendingAppointmentReminders(serviceClient, appointment.clinic_id, appointmentId, 'Patient rescheduled');
      await scheduleAppointmentReminders(serviceClient, {
        clinicId: appointment.clinic_id,
        appointmentId,
        patientId: appointment.patient_id,
        startTime: start.toISOString(),
        status: appointment.status,
      });
    } catch {
      // Non-fatal.
    }

    return NextResponse.json({
      data: {
        rescheduled: true,
        appointment_id: appointmentId,
        start_time: start.toISOString(),
        end_time: end.toISOString(),
      },
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
