import { notFound } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import DoctorProfile from '@/components/doctors/DoctorProfile';

interface DoctorPageProps {
  params: Promise<{ doctorId: string }>;
}

export default async function DoctorPage({ params }: DoctorPageProps) {
  const { doctorId } = await params;
  const supabase = await createServerSupabaseClient();

  const { data: doctor, error } = await supabase
    .from('doctors')
    .select('*, specialties(name)')
    .eq('id', doctorId)
    .is('deleted_at', null)
    .single();

  if (error || !doctor) return notFound();

  return <DoctorProfile doctor={doctor} />;
}
