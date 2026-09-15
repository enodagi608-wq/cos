import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';

interface SearchItem {
  id: string;
  name: string;
  type: 'patient' | 'doctor' | 'service' | 'appointment';
  subtitle: string;
  url: string;
}

interface SearchResponse {
  patients: SearchItem[];
  doctors: SearchItem[];
  services: SearchItem[];
  appointments: SearchItem[];
}

export async function GET(request: NextRequest) {
  const { supabase, clinicId } = await requireClinicAccess();

  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q');

  if (!q || q.length < 2) {
    return NextResponse.json({ patients: [], doctors: [], services: [], appointments: [] } satisfies SearchResponse);
  }

  const searchTerm = `%${q}%`;

  const [patientsResult, doctorsResult, servicesResult] = await Promise.all([
    supabase
      .from('patients')
      .select('id, name, phone, email')
      .eq('clinic_id', clinicId)
      .is('deleted_at', null)
        .or(`name.ilike.${searchTerm},phone.ilike.${searchTerm},email.ilike.${searchTerm}`)
      .order('name')
      .limit(5),

    supabase
      .from('doctors')
      .select('id, name, email, phone, specialties(name)')
      .eq('clinic_id', clinicId)
      .is('deleted_at', null)
      .neq('status', 'archived')
      .or(`name.ilike.${searchTerm},email.ilike.${searchTerm},phone.ilike.${searchTerm},license_number.ilike.${searchTerm}`)
      .order('name')
      .limit(5),

    supabase
      .from('services')
      .select('id, name, name_ar, category:service_categories(name)')
      .eq('clinic_id', clinicId)
      .eq('is_active', true)
      .is('deleted_at', null)
      .or(`name.ilike.${searchTerm},name_ar.ilike.${searchTerm}`)
      .order('name')
      .limit(5),
  ]);

  const patients: SearchItem[] = (patientsResult.data || []).map((p: Record<string, unknown>) => ({
    id: p.id as string,
    name: p.name as string,
    type: 'patient' as const,
    subtitle: (p.phone as string) || (p.email as string) || '',
    url: `/patients/${p.id as string}`,
  }));

  const doctors: SearchItem[] = (doctorsResult.data || []).map((d: Record<string, unknown>) => {
    const specialties = d.specialties as Record<string, unknown> | null;
    return {
      id: d.id as string,
      name: d.name as string,
      type: 'doctor' as const,
      subtitle: (specialties?.name as string) || (d.email as string) || (d.phone as string) || '',
      url: `/doctors/${d.id as string}`,
    };
  });

  const services: SearchItem[] = (servicesResult.data || []).map((s: Record<string, unknown>) => {
    const category = s.category as Record<string, unknown> | null;
    return {
      id: s.id as string,
      name: s.name as string,
      type: 'service' as const,
      subtitle: (category?.name as string) || (s.name_ar as string) || '',
      url: `/services/${s.id as string}`,
    };
  });

  let appointments: SearchItem[] = [];

  try {
    const [matchedPatients, matchedDoctors] = await Promise.all([
      supabase
        .from('patients')
        .select('id')
        .eq('clinic_id', clinicId)
        .is('deleted_at', null)
        .or(`name.ilike.${searchTerm}`)
        .limit(5),
      supabase
        .from('doctors')
        .select('id')
        .eq('clinic_id', clinicId)
        .is('deleted_at', null)
        .neq('status', 'archived')
        .or(`name.ilike.${searchTerm}`)
        .limit(5),
    ]);

    const patientIds = (matchedPatients.data || []).map((p) => p.id);
    const doctorIds = (matchedDoctors.data || []).map((d) => d.id);

    if (patientIds.length > 0 || doctorIds.length > 0) {
      const filters: string[] = [];
      if (patientIds.length > 0) filters.push(`patient_id.in.(${patientIds.join(',')})`);
      if (doctorIds.length > 0) filters.push(`doctor_id.in.(${doctorIds.join(',')})`);

      const appointmentQuery = supabase
        .from('appointments')
        .select('id, appointment_number, start_time, status, patients(first_name, last_name), doctors(name)')
        .eq('clinic_id', clinicId)
        .is('deleted_at', null)
        .or(filters.join(','))
        .order('start_time', { ascending: false })
        .limit(5);

      const { data: appointmentsData } = await appointmentQuery;

      appointments = (appointmentsData || []).map((a: Record<string, unknown>) => {
        const patients = a.patients as Record<string, unknown> | null;
        const doctors = a.doctors as Record<string, unknown> | null;
        const firstName = patients?.first_name as string | undefined;
        const lastName = patients?.last_name as string | undefined;
        return {
          id: a.id as string,
          name: [firstName, lastName].filter(Boolean).join(' ') || (a.appointment_number as string),
          type: 'appointment' as const,
          subtitle: `${(doctors?.name as string) || ''} — ${new Date(a.start_time as string).toLocaleDateString()}`,
          url: `/appointments/${a.id as string}`,
        };
      });
    }
  } catch {
    // appointments search is best-effort
  }

  return NextResponse.json({ patients, doctors, services, appointments } satisfies SearchResponse);
}
