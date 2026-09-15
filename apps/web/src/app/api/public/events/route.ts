import { NextRequest, NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase/service';
import { bookingEventSchema } from '@/lib/validators/public-booking';
import { fromZodError, badRequest, internalError } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { assertJsonRequest, assertSameOrigin, assertHoneypotEmpty } from '@/lib/api/security';
import { hashIp } from '@/lib/public/booking';
import { getClientIp } from '@/lib/api/utils';

export const runtime = 'nodejs';

/**
 * Anonymous booking funnel tracking. Only sanitized event types and data —
 * never patient PII. Server-side events (booking_submitted/confirmed/failed,
 * waitlist_joined) are also recorded by their routes; this endpoint covers
 * client-side step events.
 */
export async function POST(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'public-events', 60, 60_000);
    assertJsonRequest(request);
    assertSameOrigin(request);

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');
    assertHoneypotEmpty(body as Record<string, unknown>);

    const parsed = bookingEventSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const supabase = getServiceClient();

    const { data: clinic } = await supabase
      .from('clinics')
      .select('id')
      .eq('slug', parsed.data.clinic_slug)
      .eq('is_published', true)
      .is('deleted_at', null)
      .maybeSingle();

    if (!clinic) return badRequest('Clinic not found');

    const { error } = await supabase.from('booking_events').insert({
      clinic_id: clinic.id,
      event_type: parsed.data.event_type,
      event_data: parsed.data.event_data,
      ip_hash: hashIp(getClientIp(request)),
    });

    if (error) return internalError(error.message);

    return NextResponse.json({ data: { recorded: true } }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
