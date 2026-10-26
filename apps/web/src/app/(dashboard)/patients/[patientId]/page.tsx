import { notFound } from 'next/navigation';
import { requireClinicAccess } from '@/lib/api/utils';
import PatientProfile from '@/components/patients/PatientProfile';

interface PatientPageProps {
  params: Promise<{ patientId: string }>;
}

export default async function PatientPage({ params }: PatientPageProps) {
  const { patientId } = await params;
  const { supabase, clinicId, role } = await requireClinicAccess();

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

    return <PatientProfile limited patient={{
      id: patient.id,
      name: patient.name,
      email: patient.email,
      phone: patient.phone,
      status: patient.status,
      created_at: patient.created_at,
      updated_at: null,
    }} />;
  }

  const { data: patient, error } = await supabase
    .from('patients')
    .select('*')
    .eq('id', patientId)
    .eq('clinic_id', clinicId)
    .is('deleted_at', null)
    .single();

  if (error || !patient) return notFound();

  return <PatientProfile patient={patient} />;
}
