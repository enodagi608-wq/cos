import type { SupabaseClient } from '@supabase/supabase-js';

export interface SearchResult {
  type: 'clinic' | 'doctor' | 'specialty' | 'service';
  id: string;
  name: string;
  name_ar?: string | null;
  clinic_slug?: string | null;
  clinic_name?: string | null;
  city?: string | null;
  address?: string | null;
  specialty?: string | null;
  specialty_ar?: string | null;
  photo_url?: string | null;
  duration_minutes?: number | null;
  price?: number | null;
  languages?: string[] | null;
}

export interface SearchParams {
  q: string;
  location?: string;
  type: 'all' | 'clinic' | 'doctor' | 'specialty' | 'service';
  page: number;
  pageSize: number;
}

/**
 * Builds a full-text-ish search over published clinics, doctors, services and specialties.
 * Uses ILIKE containment search (pg_trgm-level precision comes via CI/staging tuning).
 */
export async function publicSearch(
  supabase: SupabaseClient,
  params: SearchParams,
): Promise<{ results: SearchResult[]; total: number }> {
  const { q, location, type, page, pageSize } = params;
  const term = q.trim();
  const offset = (page - 1) * pageSize;
  const results: SearchResult[] = [];
  let total = 0;
  const hasTerm = term.length > 0;

  if (type === 'all' || type === 'clinic') {
    let query = supabase
      .from('clinics')
      .select('id, name, city, address, country, slug', { count: 'exact' })
      .eq('is_published', true)
      .is('deleted_at', null);

    if (hasTerm) {
      query = query.or(`name.ilike.%${term}%,city.ilike.%${term}%,address.ilike.%${term}%`);
    }
    if (location) {
      query = query.ilike('city', `%${location}%`);
    }

    const { data, count } = await query
      .order('name')
      .range(offset, offset + pageSize - 1);

    results.push(
      ...(data ?? []).map((c) => ({
        type: 'clinic' as const,
        id: c.id,
        name: c.name,
        clinic_slug: c.slug,
        city: c.city,
        address: c.address,
      })),
    );
    total += count ?? 0;
  }

  if (type === 'all' || type === 'doctor') {
    let doctorQuery = supabase
      .from('doctors')
      .select(
        `
        id, name, photo_url, languages, is_public,
        clinics!inner(slug, name, city),
        specialties(name, name_ar)
      `,
        { count: 'exact' },
      )
      .eq('status', 'active')
      .is('deleted_at', null)
      .eq('clinics.is_published', true);

    if (hasTerm) {
      doctorQuery = doctorQuery.ilike('name', `%${term}%`);
    }
    if (location) {
      doctorQuery = doctorQuery.ilike('clinics.city', `%${location}%`);
    }

    const { data: doctorData, count: doctorCount } = await doctorQuery
      .order('name')
      .range(offset, offset + pageSize - 1);

    results.push(
      ...(doctorData ?? []).map((d: Record<string, unknown>) => {
        const clinics = d.clinics as Record<string, unknown> | null;
        const specialty = d.specialties as Record<string, unknown> | null;
        return {
          type: 'doctor' as const,
          id: String(d.id),
          name: String(d.name),
          clinic_slug: clinics?.slug ? String(clinics.slug) : null,
          clinic_name: clinics?.name ? String(clinics.name) : null,
          city: clinics?.city ? String(clinics.city) : null,
          specialty: specialty?.name ? String(specialty.name) : null,
          specialty_ar: specialty?.name_ar ? String(specialty.name_ar) : null,
          photo_url: d.photo_url ? String(d.photo_url) : null,
          languages: Array.isArray(d.languages) ? (d.languages as string[]) : null,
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
        clinics!inner(slug, name, city)
      `,
        { count: 'exact' },
      )
      .eq('active', true)
      .is('deleted_at', null)
      .eq('clinics.is_published', true);

    if (hasTerm) {
      serviceQuery = serviceQuery.or(`name.ilike.%${term}%,name_ar.ilike.%${term}%`);
    }
    if (location) {
      serviceQuery = serviceQuery.ilike('clinics.city', `%${location}%`);
    }

    const { data: serviceData, count: serviceCount } = await serviceQuery
      .order('name')
      .range(offset, offset + pageSize - 1);

    results.push(
      ...(serviceData ?? []).map((s: Record<string, unknown>) => {
        const clinics = s.clinics as Record<string, unknown> | null;
        return {
          type: 'service' as const,
          id: String(s.id),
          name: String(s.name),
          name_ar: s.name_ar ? String(s.name_ar) : null,
          clinic_slug: clinics?.slug ? String(clinics.slug) : null,
          clinic_name: clinics?.name ? String(clinics.name) : null,
          city: clinics?.city ? String(clinics.city) : null,
          duration_minutes: typeof s.duration_minutes === 'number' ? s.duration_minutes : null,
          price: typeof s.price === 'number' ? s.price : null,
        };
      }),
    );
    total += serviceCount ?? 0;
  }

  return { results, total };
}
