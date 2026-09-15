import { NextRequest, NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase/service';
import { publicWaitlistSchema } from '@/lib/validators/public-booking';
import { fromZodError, badRequest, internalError, notFound } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { assertJsonRequest, assertSameOrigin, assertHoneypotEmpty } from '@/lib/api/security';
import { joinPublicWaitlist, hashIp } from '@/lib/public/waitlist';
import { getClientIp } from '@/lib/api/utils';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'public-waitlist', 5, 60_000);
    assertJsonRequest(request);
    assertSameOrigin(request);

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');
    assertHoneypotEmpty(body as Record<string, unknown>);

    const parsed = publicWaitlistSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const supabase = getServiceClient();

    try {
      const result = await joinPublicWaitlist(supabase, parsed.data);

      const { data: clinic } = await supabase
        .from('clinics')
        .select('id')
        .eq('slug', parsed.data.clinic_slug)
        .eq('is_published', true)
        .is('deleted_at', null)
        .maybeSingle();

      if (clinic && result.created) {
        await supabase.from('booking_events').insert({
          clinic_id: clinic.id,
          event_type: 'waitlist_joined',
          event_data: { doctor_id: parsed.data.doctor_id, service_id: parsed.data.service_id },
          ip_hash: hashIp(getClientIp(request)),
        });
      }

      return NextResponse.json({ data: result }, { status: result.created ? 201 : 200 });
    } catch (waitlistError: unknown) {
      const message = waitlistError instanceof Error ? waitlistError.message : 'UNKNOWN';
      if (message === 'CLINIC_NOT_FOUND') return notFound('Clinic not found');
      if (message === 'ENTITY_NOT_AVAILABLE') return badRequest('Doctor or service is not available');
      return internalError();
    }
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
