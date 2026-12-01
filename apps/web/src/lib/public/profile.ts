import type { SupabaseClient } from '@supabase/supabase-js';

export interface PublicClinicProfile {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  cover_image_url: string | null;
  about: string | null;
  address: string | null;
  governorate: string | null;
  area: string | null;
  city: string | null;
  country: string | null;
  phone: string | null;
  whatsapp_phone: string | null;
  email: string | null;
  timezone: string;
  languages: string[];
  map_lat: number | null;
  map_lng: number | null;
  working_hours: { day_of_week: number; start_time: string; end_time: string; is_active: boolean }[];
  doctors: {
    id: string;
    name: string;
    photo_url: string | null;
    bio: string | null;
    years_experience: number | null;
    languages: string[];
    color: string;
    specialty: { id: string; name: string; name_ar: string | null } | null;
  }[];
  services: {
    id: string;
    name: string;
    name_ar: string | null;
    description: string | null;
    duration_minutes: number;
    price: number | null;
    color: string | null;
  }[];
  specialties: { id: string; name: string; name_ar: string | null }[];
  rating: { average: number | null; count: number };
}

export async function getPublicClinicProfile(
  supabase: SupabaseClient,
  slug: string,
): Promise<PublicClinicProfile | null> {
  const { data: clinic } = await supabase
    .from('clinics')
    .select('id, name, slug, logo_url, cover_image_url, about, address, governorate, area, city, country, phone, whatsapp_phone, email, timezone, languages, map_lat, map_lng')
    .eq('slug', slug)
    .eq('is_published', true)
    .eq('country', 'Lebanon')
    .is('deleted_at', null)
    .maybeSingle();

  if (!clinic) return null;

  const [workingHours, doctors, services, , reviews] = await Promise.all([
    supabase
      .from('working_hours')
      .select('day_of_week, start_time, end_time, is_active')
      .eq('clinic_id', clinic.id)
      .order('day_of_week'),
    supabase
      .from('doctors')
      .select(`
        id, name, photo_url, bio, years_experience, languages, color,
        specialties (id, name, name_ar)
      `)
      .eq('clinic_id', clinic.id)
      .eq('is_public', true)
      .eq('status', 'active')
      .is('deleted_at', null)
      .order('name'),
    supabase
      .from('services')
      .select('id, name, name_ar, description, duration_minutes, price, color')
      .eq('clinic_id', clinic.id)
      .eq('is_public', true)
      .eq('active', true)
      .is('deleted_at', null)
      .order('name'),
    supabase.from('specialties').select('id, name, name_ar'),
    supabase
      .from('reviews')
      .select('rating')
      .eq('clinic_id', clinic.id)
      .eq('status', 'approved'),
  ]);

  const clinicSpecialties = Array.from(new Map(
    (doctors.data ?? [])
      .map(d => {
        const s = d.specialties as unknown as { id?: string; name?: string; name_ar?: string | null } | null;
        if (!s?.id) return null;
        return [s.id, { id: s.id, name: s.name ?? '', name_ar: s.name_ar ?? null }] as const;
      })
      .filter((v): v is readonly [string, { id: string; name: string; name_ar: string | null }] => v !== null),
  ).values());

  const reviewRatings = reviews.data ?? [];
  const avgRating = reviewRatings.length > 0
    ? Math.round((reviewRatings.reduce((acc, r) => acc + (r.rating as number), 0) / reviewRatings.length) * 10) / 10
    : null;

  return {
    id: clinic.id,
    name: clinic.name,
    slug: clinic.slug,
    logo_url: clinic.logo_url,
    cover_image_url: clinic.cover_image_url,
    about: clinic.about,
    address: clinic.address,
    governorate: clinic.governorate ?? null,
    area: clinic.area ?? null,
    city: clinic.city,
    country: clinic.country,
    phone: clinic.phone,
    whatsapp_phone: clinic.whatsapp_phone,
    email: clinic.email,
    timezone: clinic.timezone,
    languages: clinic.languages ?? [],
    map_lat: clinic.map_lat,
    map_lng: clinic.map_lng,
    working_hours: workingHours.data ?? [],
    doctors: (doctors.data ?? []).map(d => ({
      id: d.id,
      name: d.name,
      photo_url: d.photo_url,
      bio: d.bio,
      years_experience: d.years_experience,
      languages: d.languages ?? [],
      color: d.color,
      specialty: d.specialties as unknown as PublicClinicProfile['doctors'][number]['specialty'],
    })),
    services: (services.data ?? []).map(s => ({
      id: s.id,
      name: s.name,
      name_ar: s.name_ar,
      description: s.description,
      duration_minutes: s.duration_minutes,
      price: s.price,
      color: s.color,
    })),
    specialties: [...clinicSpecialties],
    rating: { average: avgRating, count: reviewRatings.length },
  };
}
