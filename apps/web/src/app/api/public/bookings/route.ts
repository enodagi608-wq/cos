import { NextRequest, NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase/service';
import { publicBookingSchema } from '@/lib/validators/public-booking';
import { fromZodError, badRequest, internalError, conflict, notFound } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { assertJsonRequest, assertSameOrigin, assertHoneypotEmpty } from '@/lib/api/security';
import { createPublicBooking, hashIp } from '@/lib/public/booking';
import { getClientIp } from '@/lib/api/utils';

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

    // Record funnel event first (non-fatal).
    const { data: clinic } = await supabase
      .from('clinics')
      .select('id')
      .eq('slug', parsed.data.clinic_slug)
      .eq('is_published', true)
      .is('deleted_at', null)
      .maybeSingle();

    if (clinic) {
      await supabase.from('booking_events').insert({
        clinic_id: clinic.id,
        event_type: 'booking_submitted',
        event_data: { doctor_id: parsed.data.doctor_id, service_id: parsed.data.service_id, date: parsed.data.date },
        ip_hash: hashIp(getClientIp(request)),
      });
    }

    try {
      const result = await createPublicBooking(supabase, parsed.data, hashIp(getClientIp(request)));

      if (clinic) {
        await supabase.from('booking_events').insert({
          clinic_id: clinic.id,
          event_type: 'booking_confirmed',
          event_data: { appointment_number: result.appointment.appointment_number },
          ip_hash: hashIp(getClientIp(request)),
        });
      }

      return NextResponse.json({ data: result }, { status: 201 });
    } catch (bookingError: unknown) {
      const message = bookingError instanceof Error ? bookingError.message : 'UNKNOWN';

      if (clinic) {
        await supabase.from('booking_events').insert({
          clinic_id: clinic.id,
          event_type: 'booking_failed',
          event_data: { reason: message },
          ip_hash: hashIp(getClientIp(request)),
        });
      }

      if (message === 'CLINIC_NOT_FOUND') return notFound('Clinic not found');
      if (message === 'ENTITY_NOT_AVAILABLE') return badRequest('Doctor or service is not available for online booking');
      if (message === 'SLOT_UNAVAILABLE') return conflict('This slot is no longer available. Please pick another time.');
      return internalError();
    }
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
