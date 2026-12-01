import type { SupabaseClient } from '@supabase/supabase-js';
import { sanitizePostgrestTerm } from '@/lib/api/security';
import {
  calculateDistanceKm,
  findLebanonArea,
  findNearestLebanonArea,
  isWithinLebanonBounds,
} from '@/lib/lebanon/areas';

export interface SearchResult {
  type: 'clinic' | 'doctor' | 'specialty' | 'service';
  id: string;
  name: string;
  name_ar?: string | null;
  clinic_slug?: string | null;
  clinic_name?: string | null;
  governorate?: string | null;
  area?: string | null;
  city?: string | null;
  address?: string | null;
  specialty?: string | null;
  specialty_ar?: string | null;
  photo_url?: string | null;
  duration_minutes?: number | null;
  price?: number | null;
  languages?: string[] | null;
  map_lat?: number | null;
  map_lng?: number | null;
  distance_km?: number | null;
}

export interface SearchParams {
  q: string;
  location?: string;
  governorate?: string;
  area?: string;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  type: 'all' | 'clinic' | 'doctor' | 'specialty' | 'service';
  page: number;
  pageSize: number;
}

function resolveClinicCoords(
  mapLat: unknown,
  mapLng: unknown,
  area: unknown,
  city: unknown,
): { lat: number | null; lng: number | null } {
  if (
    typeof mapLat === 'number' &&
    typeof mapLng === 'number' &&
    isWithinLebanonBounds(mapLat, mapLng)
  ) {
    return { lat: mapLat, lng: mapLng };
  }
  const areaMatch =
    findLebanonArea(typeof area === 'string' ? area : null) ??
    findLebanonArea(typeof city === 'string' ? city : null);
  if (areaMatch) {
    return { lat: areaMatch.lat, lng: areaMatch.lng };
  }
  return { lat: null, lng: null };
}

/**
 * Search published Lebanon clinics, doctors, services and specialties with safe query escaping
 * and optional governorate/area + Haversine nearby distance computation.
 */
export async function publicSearch(
  supabase: SupabaseClient,
  params: SearchParams,
): Promise<{
  results: SearchResult[];
  total: number;
  nearestArea: { id: string; nameEn: string; nameAr: string; distanceKm: number } | null;
}> {
  const { q, location, governorate, area, lat, lng, radiusKm, type, page, pageSize } = params;
  const term = sanitizePostgrestTerm(q);
  const safeLocation = sanitizePostgrestTerm(location);
  const safeGovernorate = sanitizePostgrestTerm(governorate);
  const safeArea = sanitizePostgrestTerm(area);
  const hasGeo = typeof lat === 'number' && typeof lng === 'number' && isWithinLebanonBounds(lat, lng);

  const offset = (page - 1) * pageSize;
  const results: SearchResult[] = [];
  let total = 0;
  const hasTerm = term.length > 0;

  const nearestAreaInfo = hasGeo && lat !== undefined && lng !== undefined
    ? findNearestLebanonArea(lat, lng)
    : null;

  if (type === 'all' || type === 'clinic') {
    let query = supabase
      .from('clinics')
      .select('id, name, governorate, area, city, address, country, slug, map_lat, map_lng', { count: 'exact' })
      .eq('is_published', true)
      .eq('country', 'Lebanon')
      .is('deleted_at', null);

    if (hasTerm) {
      query = query.or(
        `name.ilike.%${term}%,city.ilike.%${term}%,area.ilike.%${term}%,governorate.ilike.%${term}%,address.ilike.%${term}%`,
      );
    }
    if (safeGovernorate) {
      query = query.ilike('governorate', `%${safeGovernorate}%`);
    }
    if (safeArea) {
      query = query.or(`area.ilike.%${safeArea}%,city.ilike.%${safeArea}%,address.ilike.%${safeArea}%`);
    } else if (safeLocation) {
      query = query.or(`area.ilike.%${safeLocation}%,city.ilike.%${safeLocation}%,governorate.ilike.%${safeLocation}%`);
    }

    const { data, count } = await query
      .order('name')
      .range(offset, offset + pageSize - 1);

    const mappedClinics: SearchResult[] = (data ?? []).map((c: Record<string, unknown>) => {
      const coords = resolveClinicCoords(c.map_lat, c.map_lng, c.area, c.city);
      const dist =
        hasGeo && lat !== undefined && lng !== undefined && coords.lat !== null && coords.lng !== null
          ? calculateDistanceKm(lat, lng, coords.lat, coords.lng)
          : null;

      return {
        type: 'clinic' as const,
        id: String(c.id),
        name: String(c.name),
        clinic_slug: c.slug ? String(c.slug) : null,
        governorate: c.governorate ? String(c.governorate) : null,
        area: c.area ? String(c.area) : null,
        city: c.city ? String(c.city) : null,
        address: c.address ? String(c.address) : null,
        map_lat: coords.lat,
        map_lng: coords.lng,
        distance_km: dist,
      };
    });

    const filteredClinics = radiusKm && hasGeo
      ? mappedClinics.filter((c) => c.distance_km == null || c.distance_km <= radiusKm)
      : mappedClinics;

    results.push(...filteredClinics);
    total += radiusKm && hasGeo ? filteredClinics.length : (count ?? 0);
  }

  if (type === 'all' || type === 'doctor') {
    let doctorQuery = supabase
      .from('doctors')
      .select(
        `
        id, name, photo_url, languages, is_public,
        clinics!inner(slug, name, governorate, area, city, address, country, map_lat, map_lng),
        specialties(name, name_ar)
      `,
        { count: 'exact' },
      )
      .eq('status', 'active')
      .is('deleted_at', null)
      .eq('clinics.is_published', true)
      .eq('clinics.country', 'Lebanon');

    if (hasTerm) {
      doctorQuery = doctorQuery.ilike('name', `%${term}%`);
    }
    if (safeGovernorate) {
      doctorQuery = doctorQuery.ilike('clinics.governorate', `%${safeGovernorate}%`);
    }
    if (safeArea) {
      doctorQuery = doctorQuery.ilike('clinics.area', `%${safeArea}%`);
    } else if (safeLocation) {
      doctorQuery = doctorQuery.ilike('clinics.city', `%${safeLocation}%`);
    }

    const { data: doctorData, count: doctorCount } = await doctorQuery
      .order('name')
      .range(offset, offset + pageSize - 1);

    results.push(
      ...(doctorData ?? []).map((d: Record<string, unknown>) => {
        const clinics = d.clinics as Record<string, unknown> | null;
        const specialty = d.specialties as Record<string, unknown> | null;
        const coords = resolveClinicCoords(clinics?.map_lat, clinics?.map_lng, clinics?.area, clinics?.city);
        const dist =
          hasGeo && lat !== undefined && lng !== undefined && coords.lat !== null && coords.lng !== null
            ? calculateDistanceKm(lat, lng, coords.lat, coords.lng)
            : null;
        return {
          type: 'doctor' as const,
          id: String(d.id),
          name: String(d.name),
          clinic_slug: clinics?.slug ? String(clinics.slug) : null,
          clinic_name: clinics?.name ? String(clinics.name) : null,
          governorate: clinics?.governorate ? String(clinics.governorate) : null,
          area: clinics?.area ? String(clinics.area) : null,
          city: clinics?.city ? String(clinics.city) : null,
          address: clinics?.address ? String(clinics.address) : null,
          specialty: specialty?.name ? String(specialty.name) : null,
          specialty_ar: specialty?.name_ar ? String(specialty.name_ar) : null,
          photo_url: d.photo_url ? String(d.photo_url) : null,
          languages: Array.isArray(d.languages) ? (d.languages as string[]) : null,
          map_lat: coords.lat,
          map_lng: coords.lng,
          distance_km: dist,
        };
      }),
    );
    total += doctorCount ?? 0;
  }

  if (type === 'all' || type === 'specialty') {
    let specQuery = supabase
      .from('specialties')
      .select('id, name, name_ar', { count: 'exact' });

    if (hasTerm) {
      specQuery = specQuery.or(`name.ilike.%${term}%,name_ar.ilike.%${term}%`);
    }

    const { data, count } = await specQuery
      .order('name')
      .range(offset, offset + pageSize - 1);

    results.push(
      ...(data ?? []).map((s) => ({
        type: 'specialty' as const,
        id: String(s.id),
        name: String(s.name),
        name_ar: s.name_ar ? String(s.name_ar) : null,
      })),
    );
    total += count ?? 0;
  }

  if (type === 'all' || type === 'service') {
    let serviceQuery = supabase
      .from('services')
      .select(
        `
        id, name, name_ar, description, duration_minutes, price, is_public,
        clinics!inner(slug, name, governorate, area, city, address, country, map_lat, map_lng)
      `,
        { count: 'exact' },
      )
      .eq('active', true)
      .is('deleted_at', null)
      .eq('clinics.is_published', true)
      .eq('clinics.country', 'Lebanon');

    if (hasTerm) {
      serviceQuery = serviceQuery.or(`name.ilike.%${term}%,name_ar.ilike.%${term}%`);
    }
    if (safeGovernorate) {
      serviceQuery = serviceQuery.ilike('clinics.governorate', `%${safeGovernorate}%`);
    }
    if (safeArea) {
      serviceQuery = serviceQuery.ilike('clinics.area', `%${safeArea}%`);
    } else if (safeLocation) {
      serviceQuery = serviceQuery.ilike('clinics.city', `%${safeLocation}%`);
    }

    const { data: serviceData, count: serviceCount } = await serviceQuery
      .order('name')
      .range(offset, offset + pageSize - 1);

    results.push(
      ...(serviceData ?? []).map((s: Record<string, unknown>) => {
        const clinics = s.clinics as Record<string, unknown> | null;
        const coords = resolveClinicCoords(clinics?.map_lat, clinics?.map_lng, clinics?.area, clinics?.city);
        const dist =
          hasGeo && lat !== undefined && lng !== undefined && coords.lat !== null && coords.lng !== null
            ? calculateDistanceKm(lat, lng, coords.lat, coords.lng)
            : null;
        return {
          type: 'service' as const,
          id: String(s.id),
          name: String(s.name),
          name_ar: s.name_ar ? String(s.name_ar) : null,
          clinic_slug: clinics?.slug ? String(clinics.slug) : null,
          clinic_name: clinics?.name ? String(clinics.name) : null,
          governorate: clinics?.governorate ? String(clinics.governorate) : null,
          area: clinics?.area ? String(clinics.area) : null,
          city: clinics?.city ? String(clinics.city) : null,
          address: clinics?.address ? String(clinics.address) : null,
          duration_minutes: typeof s.duration_minutes === 'number' ? s.duration_minutes : null,
          price: typeof s.price === 'number' ? s.price : null,
          map_lat: coords.lat,
          map_lng: coords.lng,
          distance_km: dist,
        };
      }),
    );
    total += serviceCount ?? 0;
  }

  if (hasGeo) {
    results.sort((a, b) => {
      if (a.distance_km === null || a.distance_km === undefined) return 1;
      if (b.distance_km === null || b.distance_km === undefined) return -1;
      return a.distance_km - b.distance_km;
    });
  }

  return {
    results,
    total,
    nearestArea: nearestAreaInfo
      ? {
          id: nearestAreaInfo.area.id,
          nameEn: nearestAreaInfo.area.nameEn,
          nameAr: nearestAreaInfo.area.nameAr,
          distanceKm: nearestAreaInfo.distanceKm,
        }
      : null,
  };
}
