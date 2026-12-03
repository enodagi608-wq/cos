import { notFound } from 'next/navigation';
import { requireClinicAccess } from '@/lib/api/utils';
import PatientProfile from '@/components/patients/PatientProfile';

interface PatientPageProps {
  params: Promise<{ patientId: string }>;
}

async function loadInitialMedicalHistory(
  supabase: Awaited<ReturnType<typeof requireClinicAccess>>['supabase'],
  patientId: string,
) {
  let initialMedicalHistory: {
    chronic_conditions: string[];
    allergies: string[];
    updated_at: string | null;
  } = {
    chronic_conditions: [],
    allergies: [],
    updated_at: null,
  };

  try {
    const { data: profileRow } = await supabase
      .from('patient_profiles')
      .select('chronic_conditions, allergies, updated_at')
      .eq('patient_id', patientId)
      .maybeSingle();
    if (profileRow) {
      initialMedicalHistory = {
        chronic_conditions: Array.isArray(profileRow.chronic_conditions) ? profileRow.chronic_conditions : [],
        allergies: Array.isArray(profileRow.allergies) ? profileRow.allergies : [],
        updated_at: profileRow.updated_at ?? null,
      };
    }
  } catch {
    // Gracefully fall back if patient_profiles row does not exist yet.
  }

  return initialMedicalHistory;
}

export default async function PatientPage({ params }: PatientPageProps) {
  const { patientId } = await params;
  const { supabase, clinicId, role } = await requireClinicAccess();

  let initialNotes = '';
  let initialNotesUpdatedAt: string | null = null;
  try {
    const { data: noteRow } = await supabase
      .from('patient_notes')
      .select('notes, updated_at')
      .eq('clinic_id', clinicId)
      .eq('patient_id', patientId)
      .maybeSingle();
    if (noteRow) {
      initialNotes = noteRow.notes ?? '';
      initialNotesUpdatedAt = noteRow.updated_at ?? null;
    }
  } catch {
    // Gracefully fall back if patient_notes migration has not been applied yet.
  }

  if (role === 'receptionist') {
    const { data, error } = await supabase.rpc('list_reception_patient_directory', {
      p_clinic_id: clinicId,
      p_search: null,
      p_status: 'all',
      p_offset: 0,
      p_limit: 1,
      p_patient_ids: [patientId],
    });
    const patient = data?.data?.[0];
    if (error || !patient) return notFound();

    const initialMedicalHistory = await loadInitialMedicalHistory(supabase, patientId);

    return (
      <PatientProfile
        limited
        userRole={role}
        initialNotes={initialNotes}
        initialNotesUpdatedAt={initialNotesUpdatedAt}
        initialMedicalHistory={initialMedicalHistory}
        patient={{
          id: patient.id,
          name: patient.name,
          email: patient.email,
          phone: patient.phone,
          status: patient.status,
          created_at: patient.created_at,
          updated_at: null,
        }}
      />
    );
  }

  const { data: patient, error } = await supabase
    .from('patients')
    .select('*')
    .eq('id', patientId)
    .eq('clinic_id', clinicId)
    .is('deleted_at', null)
    .single();

  if (error || !patient) return notFound();

  const initialMedicalHistory = await loadInitialMedicalHistory(supabase, patientId);

  return (
    <PatientProfile
      patient={patient}
      userRole={role}
      initialNotes={initialNotes || (patient.notes ?? '')}
      initialNotesUpdatedAt={initialNotesUpdatedAt}
      initialMedicalHistory={initialMedicalHistory}
    />
  );
}
