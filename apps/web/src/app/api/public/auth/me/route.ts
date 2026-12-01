import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { unauthorized, internalError } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { assertSameOrigin } from '@/lib/api/security';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'public-auth-me-get', 60, 60_000);
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return unauthorized('Not signed in');

    const meta = user.user_metadata ?? {};
    const metaLocation = {
      governorate: typeof meta.governorate === 'string' ? meta.governorate : null,
      area: typeof meta.area === 'string' ? meta.area : null,
      city: typeof meta.city === 'string' ? meta.city : null,
      location_lat: typeof meta.location_lat === 'number' ? meta.location_lat : null,
      location_lng: typeof meta.location_lng === 'number' ? meta.location_lng : null,
    };

    const { data: patient, error } = await supabase
      .from('patients')
      .select('id, name, email, phone, clinic_id, governorate, area, city, communication_preferences, consent_for_contact')
      .eq('auth_uid', user.id)
      .is('deleted_at', null)
      .maybeSingle();

    if (error) {
      const { data: basicPatient } = await supabase
        .from('patients')
        .select('id, name, email, phone, clinic_id, communication_preferences, consent_for_contact')
        .eq('auth_uid', user.id)
        .is('deleted_at', null)
        .maybeSingle();
      return NextResponse.json({
        data: {
          user_id: user.id,
          location: metaLocation,
          patient: basicPatient
            ? {
                ...basicPatient,
                governorate: metaLocation.governorate,
                area: metaLocation.area,
                city: metaLocation.city,
              }
            : null,
        },
      });
    }

    return NextResponse.json({
      data: {
        user_id: user.id,
        location: {
          governorate: patient?.governorate ?? metaLocation.governorate,
          area: patient?.area ?? metaLocation.area,
          city: patient?.city ?? metaLocation.city,
          location_lat: metaLocation.location_lat,
          location_lng: metaLocation.location_lng,
        },
        patient: patient
          ? {
              ...patient,
              governorate: patient.governorate ?? metaLocation.governorate,
              area: patient.area ?? metaLocation.area,
              city: patient.city ?? metaLocation.city,
            }
          : null,
      },
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

export async function POST(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'public-auth-me-signout', 30, 60_000);
    assertSameOrigin(request);
    const supabase = await createServerSupabaseClient();
    await supabase.auth.signOut();
    return NextResponse.json({ data: { signed_out: true } });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
