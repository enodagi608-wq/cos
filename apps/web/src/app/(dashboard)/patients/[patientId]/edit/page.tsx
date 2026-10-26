import { notFound } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import PatientEditForm from '@/components/patients/PatientEditForm';

interface PatientEditPageProps {
  params: Promise<{ patientId: string }>;
}

export default async function PatientEditPage({ params }: PatientEditPageProps) {
  const { patientId } = await params;
  const supabase = await createServerSupabaseClient();

  const { data: patient, error } = await supabase
    .from('patients')
    .select('*')
    .eq('id', patientId)
    .is('deleted_at', null)
    .single();

  if (error || !patient) return notFound();

  return <PatientEditForm patient={patient} />;
}
