import { notFound } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import DoctorEditForm from '@/components/doctors/DoctorEditForm';

interface DoctorEditPageProps {
  params: Promise<{ doctorId: string }>;
}

export default async function DoctorEditPage({ params }: DoctorEditPageProps) {
  const { doctorId } = await params;
  const supabase = await createServerSupabaseClient();

  const { data: doctor, error } = await supabase
    .from('doctors')
    .select('*')
    .eq('id', doctorId)
    .is('deleted_at', null)
    .single();

  if (error || !doctor) return notFound();

  return <DoctorEditForm doctor={doctor} />;
}
