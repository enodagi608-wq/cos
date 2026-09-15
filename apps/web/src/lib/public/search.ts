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

  const matchClinic = hasTerm
    ? (c: { name: string; city?: string | null; address?: string | null }) =>
        c.name.toLowerCase().includes(term.toLowerCase()) ||
        (c.city?.toLowerCase().includes(term.toLowerCase()) ?? false) ||
        (c.address?.toLowerCase().includes(term.toLowerCase()) ?? false)
    : () => true;

  const matchDoctor = hasTerm
    ? (d: { name: string; specialty?: string | null; languages?: string[] | null }) =>
        d.name.toLowerCase().includes(term.toLowerCase()) ||
        (d.specialty?.toLowerCase().includes(term.toLowerCase()) ?? false) ||
        (d.languages?.some(l => l.toLowerCase().includes(term.toLowerCase())) ?? false)
    : () => true;

  if (type === 'all' || type === 'clinic') {
    const query = supabase
      .from('clinics')
      .select('id, name, city, address, country, slug', { count: 'exact' })
      .eq('is_published', true)
      .is('deleted_at', null)
      .order('name')
      .range(offset, offset + pageSize - 1);

    if (hasTerm) {
      const match = matchClinic;
      const { data } = await supabase
        .from('clinics')
        .select('id, name, city, address, country, slug')
        .eq('is_published', true)
        .is('deleted_at', null);
      const filtered = (data ?? []).filter(match).slice(offset, offset + pageSize);
      results.push(...filtered.map(c => ({ type: 'clinic' as const, id: c.id, name: c.name, clinic_slug: c.slug, city: c.city, address: c.address })));
      total = filtered.length;
      // Keep it simple: when a term is present we filter in memory (published clinic counts are small).
    } else {
      const { data, count } = await query;
      results.push(...(data ?? []).map(c => ({ type: 'clinic' as const, id: c.id, name: c.name, clinic_slug: c.slug, city: c.city, address: c.address })));
      total = count ?? 0;
    }
  }

  if (type === 'all' || type === 'doctor') {
    const match = matchDoctor;
    const { data } = await supabase
      .from('doctors')
      .select(`
        id, name, photo_url, languages, is_public,
        clinics!inner(slug, name, city),
        specialties(name, name_ar)
      `)
      .eq('status', 'active')
      .is('deleted_at', null)
      .eq('clinics.is_published', true);
    const normalized = (data ?? []).map((d: Record<string, unknown>) => {
      const clinics = d.clinics as Record<string, unknown> | null;
      const specialty = d.specialties as Record<string, unknown> | null;
      return {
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
    });
    const filtered = match
      ? normalized.filter(match)
      : normalized;
    if (location) {
      const loc = location.toLowerCase();
      filtered.splice(0, filtered.length, ...filtered.filter(d => (d.city?.toLowerCase() ?? '').includes(loc)));
    }
    results.push(...filtered.slice(offset, offset + pageSize).map(d => ({ type: 'doctor' as const, ...d })));
    total += filtered.length;
  }

  if (type === 'all' || type === 'specialty') {
    const { data } = await supabase
      .from('specialties')
      .select('id, name, name_ar');
    const all = (data ?? []).map(s => ({ type: 'specialty' as const, id: String(s.id), name: String(s.name), name_ar: s.name_ar ? String(s.name_ar) : null }));
    const filtered = hasTerm
      ? all.filter(s => s.name.toLowerCase().includes(term.toLowerCase()) || (s.name_ar?.toLowerCase().includes(term.toLowerCase()) ?? false))
      : all;
    results.push(...filtered.slice(offset, offset + pageSize));
    total += filtered.length;
  }

  if (type === 'all' || type === 'service') {
    const { data } = await supabase
      .from('services')
      .select(`
        id, name, name_ar, description, duration_minutes, price, is_public,
        clinics!inner(slug, name, city)
      `)
      .eq('active', true)
      .is('deleted_at', null)
      .eq('clinics.is_published', true);
    const normalized = (data ?? []).map((s: Record<string, unknown>) => {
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
    });
    const filtered = hasTerm
      ? normalized.filter(s => s.name.toLowerCase().includes(term.toLowerCase()) || (s.name_ar?.toLowerCase().includes(term.toLowerCase()) ?? false))
      : normalized;
    results.push(...filtered.slice(offset, offset + pageSize));
    total += filtered.length;
  }

  return { results, total };
}
