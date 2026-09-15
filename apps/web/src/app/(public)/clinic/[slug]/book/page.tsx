import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getPublicClinicProfile } from '@/lib/public/profile';
import { BookingWizard } from '@/components/public/BookingWizard';

export const revalidate = 60;

interface BookPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ specialty?: string; doctor?: string; service?: string }>;
}

export async function generateMetadata({ params }: BookPageProps): Promise<Metadata> {
  const { slug } = await params;
  const supabase = await createServerSupabaseClient();
  const profile = await getPublicClinicProfile(supabase, slug);

  if (!profile) return { title: 'Book an appointment' };
  return {
    title: `Book an appointment — ${profile.name}`,
    description: `Book your appointment at ${profile.name} online.`,
  };
}

export default async function BookPage({ params, searchParams }: BookPageProps) {
  const { slug } = await params;
  const t = await getTranslations('public.wizard');
  const sp = await searchParams;
  const supabase = await createServerSupabaseClient();
  const profile = await getPublicClinicProfile(supabase, slug);

  if (!profile) notFound();

  return (
    <div>
      <div className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
        <div className="mx-auto max-w-2xl px-4 py-8 text-center">
          <p className="text-sm font-medium text-[#2563EB]">{profile.name}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A]">{t('title')}</h1>
          <p className="mt-1 text-sm text-[#64748B]">{t('subtitle')}</p>
        </div>
      </div>
      <BookingWizard
        clinicSlug={slug}
        initialSpecialtyId={sp.specialty}
        initialDoctorId={sp.doctor}
        initialServiceId={sp.service}
      />
    </div>
  );
}
