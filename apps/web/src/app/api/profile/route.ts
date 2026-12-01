export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/api/utils';
import { assertSameOrigin, isSafeAvatarUrl } from '@/lib/api/security';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { badRequest, internalError } from '@/lib/api/errors';
import { resolveLebanonLocation } from '@/lib/lebanon/user-location';

function extractMetadataLocation(userMetadata: Record<string, unknown> | undefined) {
  const gov = typeof userMetadata?.governorate === 'string' ? userMetadata.governorate : null;
  const area = typeof userMetadata?.area === 'string' ? userMetadata.area : null;
  const city = typeof userMetadata?.city === 'string' ? userMetadata.city : null;
  const lat = typeof userMetadata?.location_lat === 'number' ? userMetadata.location_lat : null;
  const lng = typeof userMetadata?.location_lng === 'number' ? userMetadata.location_lng : null;
  return { governorate: gov, area, city, location_lat: lat, location_lng: lng };
}

export async function GET() {
  try {
    const { supabase, user } = await requireAuth();
    const metaLoc = extractMetadataLocation(user.user_metadata);

    const { data, error } = await supabase
      .from('users')
      .select(
        'id, email, display_name, phone, avatar, preferred_language, governorate, area, city, location_lat, location_lng, registration_status, created_at',
      )
      .eq('auth_uid', user.id)
      .maybeSingle();

    if (error) {
      // Fallback if location columns have not yet been migrated
      const { data: basicData, error: basicError } = await supabase
        .from('users')
        .select('id, email, display_name, phone, avatar, preferred_language, registration_status, created_at')
        .eq('auth_uid', user.id)
        .maybeSingle();
      if (basicError) return badRequest('Unable to load profile');
      return NextResponse.json({
        data: basicData ? { ...basicData, ...metaLoc } : null,
      });
    }

    if (!data) return NextResponse.json({ data: null });

    return NextResponse.json({
      data: {
        ...data,
        governorate: data.governorate ?? metaLoc.governorate,
        area: data.area ?? metaLoc.area,
        city: data.city ?? metaLoc.city,
        location_lat: data.location_lat ?? metaLoc.location_lat,
        location_lng: data.location_lng ?? metaLoc.location_lng,
      },
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

export async function PUT(request: NextRequest) {
  try {
    assertSameOrigin(request);
    rateLimitOrThrow(request, 'profile-update', 20, 60_000);

    const { supabase, user } = await requireAuth();
    const body = (await request.json().catch(() => null)) as {
      display_name?: string;
      phone?: string | null;
      preferred_language?: 'ar' | 'en';
      avatar?: string | null;
      governorate?: string | null;
      area?: string | null;
      city?: string | null;
      location_lat?: number | null;
      location_lng?: number | null;
    } | null;

    if (!body) return badRequest('Invalid JSON body');

    const updates: Record<string, unknown> = {};
    if (typeof body.display_name === 'string') {
      const trimmed = body.display_name.trim();
      if (!trimmed) return badRequest('Display name cannot be empty');
      updates.display_name = trimmed.slice(0, 120);
    }
    if (body.phone !== undefined) {
      updates.phone = typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim().slice(0, 40) : null;
    }
    if (body.preferred_language === 'ar' || body.preferred_language === 'en') {
      updates.preferred_language = body.preferred_language;
    }
    if (body.avatar !== undefined) {
      if (typeof body.avatar === 'string' && body.avatar.trim()) {
        const trimmedAvatar = body.avatar.trim();
        if (!isSafeAvatarUrl(trimmedAvatar)) {
          return badRequest('Invalid avatar URL');
        }
        updates.avatar = trimmedAvatar;
      } else {
        updates.avatar = null;
      }
    }

    const hasLocationFields =
      body.governorate !== undefined ||
      body.area !== undefined ||
      body.city !== undefined ||
      body.location_lat !== undefined ||
      body.location_lng !== undefined;

    let resolvedLoc: ReturnType<typeof resolveLebanonLocation> | null = null;
    if (hasLocationFields) {
      resolvedLoc = resolveLebanonLocation({
        governorate: body.governorate ?? null,
        area: body.area ?? null,
        city: body.city ?? null,
        lat: typeof body.location_lat === 'number' ? body.location_lat : null,
        lng: typeof body.location_lng === 'number' ? body.location_lng : null,
      });
      updates.governorate = resolvedLoc.governorate;
      updates.area = resolvedLoc.area ? resolvedLoc.area.slice(0, 100) : null;
      updates.city = resolvedLoc.city ? resolvedLoc.city.slice(0, 100) : null;
      updates.location_lat = resolvedLoc.lat;
      updates.location_lng = resolvedLoc.lng;
    }

    if (Object.keys(updates).length === 0) {
      return badRequest('No valid profile fields provided');
    }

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

    const { data, error } = await supabase
      .from('users')
      .update(updates)
      .eq('auth_uid', user.id)
      .select(
        'id, email, display_name, phone, avatar, preferred_language, governorate, area, city, location_lat, location_lng, registration_status',
      )
      .single();

    if (error && hasLocationFields) {
      // Fallback if location columns have not yet been migrated in DB
      const basicUpdates = { ...updates };
      delete basicUpdates.governorate;
      delete basicUpdates.area;
      delete basicUpdates.city;
      delete basicUpdates.location_lat;
      delete basicUpdates.location_lng;

      if (Object.keys(basicUpdates).length > 0) {
        const { data: basicData, error: basicError } = await supabase
          .from('users')
          .update(basicUpdates)
          .eq('auth_uid', user.id)
          .select('id, email, display_name, phone, avatar, preferred_language, registration_status')
          .single();
        if (basicError) return badRequest('Unable to update profile');
        return NextResponse.json({
          data: {
            ...basicData,
            governorate: resolvedLoc?.governorate ?? null,
            area: resolvedLoc?.area ?? null,
            city: resolvedLoc?.city ?? null,
            location_lat: resolvedLoc?.lat ?? null,
            location_lng: resolvedLoc?.lng ?? null,
          },
        });
      }

      const { data: currentData } = await supabase
        .from('users')
        .select('id, email, display_name, phone, avatar, preferred_language, registration_status')
        .eq('auth_uid', user.id)
        .maybeSingle();

      return NextResponse.json({
        data: {
          ...(currentData ?? {}),
          governorate: resolvedLoc?.governorate ?? null,
          area: resolvedLoc?.area ?? null,
          city: resolvedLoc?.city ?? null,
          location_lat: resolvedLoc?.lat ?? null,
          location_lng: resolvedLoc?.lng ?? null,
        },
      });
    }

    if (error) return badRequest('Unable to update profile');
    return NextResponse.json({ data });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
