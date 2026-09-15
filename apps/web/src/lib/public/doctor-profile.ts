import type { SupabaseClient } from '@supabase/supabase-js';

export interface PublicDoctorProfile {
  id: string;
  name: string;
  photo_url: string | null;
  bio: string | null;
  years_experience: number | null;
  languages: string[];
  color: string;
  specialty: { id: string; name: string; name_ar: string | null } | null;
  working_hours: { day_of_week: number; start_time: string; end_time: string; is_active: boolean }[];
  services: {
    id: string;
    name: string;
    name_ar: string | null;
    description: string | null;
    duration_minutes: number;
    price: number | null;
    color: string | null;
  }[];
  clinic: {
    id: string;
    slug: string;
    name: string;
    logo_url: string | null;
    address: string | null;
    city: string | null;
    phone: string | null;
  } | null;
}

export async function getPublicDoctorProfile(
  supabase: SupabaseClient,
  slug: string,
  doctorId: string,
): Promise<PublicDoctorProfile | null> {
  const { data: clinic } = await supabase
    .from('clinics')
    .select('id, slug, name, logo_url, address, city, phone')
    .eq('slug', slug)
    .eq('is_published', true)
    .is('deleted_at', null)
    .maybeSingle();

  if (!clinic) return null;

  const { data: doctor } = await supabase
    .from('doctors')
    .select(`
      id, name, photo_url, bio, years_experience, languages, color,
      specialties (id, name, name_ar)
    `)
    .eq('id', doctorId)
    .eq('clinic_id', clinic.id)
    .eq('is_public', true)
    .eq('status', 'active')
    .is('deleted_at', null)
    .maybeSingle();

  if (!doctor) return null;

  const [hoursResult, linksResult] = (await Promise.all([
    supabase
      .from('doctor_working_hours')
      .select('day_of_week, start_time, end_time, is_active')
      .eq('doctor_id', doctorId)
      .order('day_of_week'),
    supabase
      .from('doctor_services')
      .select(`
        service_id,
        price_override,
        services (
          id, name, name_ar, description, duration_minutes, price, color
        )
      `)
      .eq('doctor_id', doctorId),
  ])) as unknown as [
    { data: { day_of_week: number; start_time: string; end_time: string; is_active: boolean }[] | null },
    { data: { service_id: string; price_override: number | null; services: Record<string, unknown>[] | null }[] | null },
  ];

  const services = (linksResult.data ?? [])
    .map(ds => {
      const s = ds.services?.[0] as
        | {
            id: string; name: string; name_ar?: string | null; description?: string | null;
            duration_minutes: number; price?: number | null; color?: string | null;
          }
        | null
        | undefined;
      if (!s) return null;
      return {
        id: s.id,
        name: s.name,
        name_ar: s.name_ar ?? null,
        description: s.description ?? null,
        duration_minutes: s.duration_minutes,
        price: ds.price_override ?? s.price ?? null,
        color: s.color ?? null,
      };
    })
    .filter((s): s is NonNullable<typeof s> => s !== null);

  return {
    id: doctor.id,
    name: doctor.name,
    photo_url: doctor.photo_url,
    bio: doctor.bio,
    years_experience: doctor.years_experience,
    languages: doctor.languages ?? [],
    color: doctor.color,
    specialty: doctor.specialties as unknown as PublicDoctorProfile['specialty'],
    working_hours: hoursResult.data ?? [],
    services,
    clinic: {
      id: clinic.id,
      slug: clinic.slug,
      name: clinic.name,
      logo_url: clinic.logo_url,
      address: clinic.address,
      city: clinic.city,
      phone: clinic.phone,
    },
  };
}
