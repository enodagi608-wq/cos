export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getServiceClient } from '@/lib/supabase/service';
import { getPublicDoctorProfile } from '@/lib/public/doctor-profile';
import { notFound, internalError } from '@/lib/api/errors';
import { generateSlots } from '@/lib/scheduling/slots';
import { addDays } from 'date-fns';

export const revalidate = 60;

const NEXT_AVAILABLE_HORIZON_DAYS = 14;

function toDateStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

async function findNextAvailable(
  supabase: ReturnType<typeof getServiceClient>,
  clinicId: string,
  doctorId: string,
  services: { id: string; duration_minutes: number }[],
): Promise<{ date: string; start_time: string; service_id: string } | null> {
  if (services.length === 0) return null;

  const now = new Date();
  for (let i = 0; i < NEXT_AVAILABLE_HORIZON_DAYS; i += 1) {
    const day = addDays(now, i);
    const dateStr = toDateStr(day);

    for (const service of services) {
      const slots = await generateSlots(
        {
          doctorId,
          date: dateStr,
          clinicId,
          serviceDuration: service.duration_minutes,
        },
        supabase,
      );

      const available = slots.find(s => s.available);
      if (available) {
        return { date: dateStr, start_time: available.start_time, service_id: service.id };
      }
    }
  }
  return null;
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string; doctorId: string }> },
) {
  try {
    const { slug, doctorId } = await params;
    const supabase = await createServerSupabaseClient();

    const profile = await getPublicDoctorProfile(supabase, slug, doctorId);
    if (!profile) return notFound('Doctor not found');

    const serviceClient = getServiceClient();
    const nextAvailable = profile.clinic
      ? await findNextAvailable(
          serviceClient,
          profile.clinic.id,
          doctorId,
          profile.services.map(s => ({ id: s.id, duration_minutes: s.duration_minutes })),
        )
      : null;

    return NextResponse.json({ data: { ...profile, next_available: nextAvailable } });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
