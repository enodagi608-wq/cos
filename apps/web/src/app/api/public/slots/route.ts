import { NextRequest, NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase/service';
import { publicSlotsSchema } from '@/lib/validators/public-booking';
import { fromZodError, badRequest, internalError } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { generateSlots } from '@/lib/scheduling/slots';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'public-slots', 120, 60_000);

    const url = new URL(request.url);
    const params = publicSlotsSchema.safeParse(Object.fromEntries(url.searchParams));
    if (!params.success) return fromZodError(params.error);

    const { clinic_slug, doctor_id, service_id, date } = params.data;
    const supabase = getServiceClient();

    const { data: clinic } = await supabase
      .from('clinics')
      .select('id, is_published')
      .eq('slug', clinic_slug)
      .eq('is_published', true)
      .is('deleted_at', null)
      .maybeSingle();

    if (!clinic) return badRequest('Clinic not found or not published');

    const [{ data: doctor }, { data: service }, { data: link }] = await Promise.all([
      supabase
        .from('doctors')
        .select('id, before_buffer_minutes, after_buffer_minutes')
        .eq('id', doctor_id)
        .eq('clinic_id', clinic.id)
        .eq('is_public', true)
        .eq('status', 'active')
        .is('deleted_at', null)
        .maybeSingle(),
      supabase
        .from('services')
        .select('id, duration_minutes, before_buffer, after_buffer')
        .eq('id', service_id)
        .eq('clinic_id', clinic.id)
        .eq('is_public', true)
        .eq('active', true)
        .is('deleted_at', null)
        .maybeSingle(),
      supabase
        .from('doctor_services')
        .select('before_buffer_override, after_buffer_override')
        .eq('doctor_id', doctor_id)
        .eq('service_id', service_id)
        .maybeSingle(),
    ]);

    if (!doctor || !service) return badRequest('Doctor or service not available for online booking');

    const beforeBuffer = link?.before_buffer_override ?? service.before_buffer ?? doctor.before_buffer_minutes ?? 5;
    const afterBuffer = link?.after_buffer_override ?? service.after_buffer ?? doctor.after_buffer_minutes ?? 5;

    const slots = await generateSlots(
      {
        doctorId: doctor_id,
        date,
        clinicId: clinic.id,
        serviceDuration: service.duration_minutes,
        serviceBeforeBuffer: beforeBuffer,
        serviceAfterBuffer: afterBuffer,
      },
      supabase,
    );

    return NextResponse.json({
      data: {
        date,
        doctor_id,
        service_id,
        slots: slots
          .filter(s => s.available)
          .map(s => ({ start_time: s.start_time, end_time: s.end_time })),
      },
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
