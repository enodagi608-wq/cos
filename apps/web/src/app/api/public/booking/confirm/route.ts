import { NextRequest, NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase/service';
import { notFound, internalError } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';

export const runtime = 'nodejs';

/**
 * Public confirmation verification via token. The token is only known to the
 * booking requester (and clinic) — used for QR verification and confirmation pages.
 */
export async function GET(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'public-confirm', 60, 60_000);

    const url = new URL(request.url);
    const token = url.searchParams.get('token');
    if (!token || token.length < 16) return notFound('Appointment not found');

    const supabase = getServiceClient();

    const { data: appointment, error } = await supabase
      .from('appointments')
      .select(`
        id, appointment_number, status, start_time, end_time, timezone, source, confirmation_token,
        doctors (id, name),
        services (id, name, name_ar, duration_minutes, price),
        patients (id),
        clinics!appointments_clinic_id_fkey (id, slug, name, address, city, phone, logo_url, timezone)
      `)
      .eq('confirmation_token', token)
      .is('deleted_at', null)
      .maybeSingle();

    if (error) return internalError(error.message);
    if (!appointment) return notFound('Appointment not found');

    return NextResponse.json({
      data: {
        id: appointment.id,
        appointment_number: appointment.appointment_number,
        status: appointment.status,
        start_time: appointment.start_time,
        end_time: appointment.end_time,
        timezone: appointment.timezone,
        source: appointment.source,
        doctor: appointment.doctors,
        service: appointment.services,
        clinic: appointment.clinics,
      },
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
