export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { sanitizePostgrestTerm } from '@/lib/api/security';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';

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
  rateLimitOrThrow(request, 'clinic-search', 60, 60_000);
  const { supabase, clinicId, role } = await requireClinicAccess();

  const { searchParams } = new URL(request.url);
  const q = sanitizePostgrestTerm(searchParams.get('q'));

  if (!q || q.length < 2) {
    return NextResponse.json({ patients: [], doctors: [], services: [], appointments: [] } satisfies SearchResponse);
  }

  const searchTerm = `%${q}%`;

  let patientRows: Array<Record<string, unknown>> = [];
  if (role === 'receptionist') {
    const { data, error } = await supabase.rpc('list_reception_patient_directory', {
      p_clinic_id: clinicId,
      p_search: q,
      p_status: 'all',
      p_offset: 0,
      p_limit: 5,
      p_patient_ids: null,
    });
    if (error || !data) return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Patient search failed' }, { status: 500 });
    patientRows = data.data ?? [];
  } else {
    const { data, error } = await supabase
      .from('patients')
      .select('id, name, phone, email')
      .eq('clinic_id', clinicId)
      .is('deleted_at', null)
      .or(`name.ilike.${searchTerm},phone.ilike.${searchTerm},email.ilike.${searchTerm}`)
      .order('name')
      .limit(5);
    if (error) return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Patient search failed' }, { status: 500 });
    patientRows = data ?? [];
  }

  const [doctorsResult, servicesResult] = await Promise.all([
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

  const patients: SearchItem[] = patientRows.map((p: Record<string, unknown>) => ({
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
      role === 'receptionist'
        ? Promise.resolve({ data: patientRows.map((patient) => ({ id: patient.id as string })), error: null })
        : supabase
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
        .select(role === 'receptionist'
          ? 'id, appointment_number, start_time, status, patient_id, doctors(name)'
          : 'id, appointment_number, start_time, status, patients(first_name, last_name), doctors(name)')
        .eq('clinic_id', clinicId)
        .is('deleted_at', null)
        .or(filters.join(','))
        .order('start_time', { ascending: false })
        .limit(5);

      const { data: appointmentsData } = await appointmentQuery;

      const appointmentRows = (appointmentsData ?? []) as unknown as Array<Record<string, unknown>>;
      let receptionPatientsById = new Map<string, Record<string, unknown>>();
      if (role === 'receptionist' && appointmentRows.length) {
        const { data: directory } = await supabase.rpc('list_reception_patient_directory', {
          p_clinic_id: clinicId,
          p_search: null,
          p_status: 'all',
          p_offset: 0,
          p_limit: 100,
          p_patient_ids: [...new Set(appointmentRows
            .map((appointment) => appointment.patient_id)
            .filter((id): id is string => typeof id === 'string'))],
        });
        const directoryRows = (directory?.data ?? []) as Array<Record<string, unknown>>;
        receptionPatientsById = new Map(directoryRows.map((patient) => [String(patient.id), patient]));
      }

      appointments = appointmentRows.map((a) => {
        const patients = role === 'receptionist'
          ? receptionPatientsById.get(a.patient_id as string) ?? null
          : a.patients as Record<string, unknown> | null;
        const doctors = a.doctors as Record<string, unknown> | null;
        const patientName = patients?.name as string | undefined
          ?? [patients?.first_name, patients?.last_name].filter(Boolean).join(' ');
        return {
          id: a.id as string,
          name: patientName || (a.appointment_number as string),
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
