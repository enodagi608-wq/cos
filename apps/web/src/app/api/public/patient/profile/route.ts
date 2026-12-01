import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { patientPreferencesSchema } from '@/lib/validators/public-booking';
import { fromZodError, unauthorized, badRequest, internalError } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { assertJsonRequest, assertSameOrigin } from '@/lib/api/security';
import { resolveLebanonLocation } from '@/lib/lebanon/user-location';

export const runtime = 'nodejs';

export async function GET(_request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return unauthorized('Not signed in');

    const meta = user.user_metadata ?? {};
    const metaLoc = {
      governorate: typeof meta.governorate === 'string' ? meta.governorate : null,
      area: typeof meta.area === 'string' ? meta.area : null,
      city: typeof meta.city === 'string' ? meta.city : null,
    };

    const { data: patient, error } = await supabase
      .from('patients')
      .select(
        'id, name, email, phone, gender, birth_date, governorate, area, city, communication_preferences, consent_for_contact, created_at',
      )
      .eq('auth_uid', user.id)
      .is('deleted_at', null)
      .maybeSingle();

    if (error) {
      const { data: basicPatient } = await supabase
        .from('patients')
        .select('id, name, email, phone, gender, birth_date, communication_preferences, consent_for_contact, created_at')
        .eq('auth_uid', user.id)
        .is('deleted_at', null)
        .maybeSingle();
      if (!basicPatient) return unauthorized('No patient account linked');
      return NextResponse.json({ data: { ...basicPatient, ...metaLoc } });
    }

    if (!patient) return unauthorized('No patient account linked');

    return NextResponse.json({
      data: {
        ...patient,
        governorate: patient.governorate ?? metaLoc.governorate,
        area: patient.area ?? metaLoc.area,
        city: patient.city ?? metaLoc.city,
      },
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

export async function PUT(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'patient-profile-update', 20, 60_000);
    assertJsonRequest(request);
    assertSameOrigin(request);

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = patientPreferencesSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return unauthorized('Not signed in');

    const { data: patient } = await supabase
      .from('patients')
      .select('id')
      .eq('auth_uid', user.id)
      .is('deleted_at', null)
      .maybeSingle();

    if (!patient) return unauthorized('No patient account linked');

    const hasLocation =
      parsed.data.governorate !== undefined ||
      parsed.data.area !== undefined ||
      parsed.data.city !== undefined;

    const resolvedLoc = hasLocation
      ? resolveLebanonLocation({
          governorate: parsed.data.governorate ?? null,
          area: parsed.data.area ?? null,
          city: parsed.data.city ?? null,
        })
      : null;

    if (resolvedLoc) {
      await supabase.auth
        .updateUser({
          data: {
            governorate: resolvedLoc.governorate,
            area: resolvedLoc.area,
            city: resolvedLoc.city,
            location_lat: resolvedLoc.lat,
            location_lng: resolvedLoc.lng,
          },
        })
        .catch(() => undefined);
    }

    const updatePayload: Record<string, unknown> = {
      communication_preferences: parsed.data.communication_preferences,
      consent_for_contact: parsed.data.consent_for_contact,
      updated_at: new Date().toISOString(),
    };

    if (resolvedLoc) {
      updatePayload.governorate = resolvedLoc.governorate;
      updatePayload.area = resolvedLoc.area;
      updatePayload.city = resolvedLoc.city;
    }

    const { error } = await supabase
      .from('patients')
      .update(updatePayload)
      .eq('id', patient.id);

    if (error && hasLocation) {
      // Fallback if patient location columns aren't migrated yet
      const { error: fallbackError } = await supabase
        .from('patients')
        .update({
          communication_preferences: parsed.data.communication_preferences,
          consent_for_contact: parsed.data.consent_for_contact,
          updated_at: new Date().toISOString(),
        })
        .eq('id', patient.id);
      if (fallbackError) return internalError(fallbackError.message);
    } else if (error) {
      return internalError(error.message);
    }

    return NextResponse.json({
      data: {
        saved: true,
        ...(resolvedLoc
          ? {
              governorate: resolvedLoc.governorate,
              area: resolvedLoc.area,
              city: resolvedLoc.city,
              location_lat: resolvedLoc.lat,
              location_lng: resolvedLoc.lng,
            }
          : {}),
      },
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
