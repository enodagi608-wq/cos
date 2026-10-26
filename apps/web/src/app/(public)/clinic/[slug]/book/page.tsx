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
      <div className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="mx-auto max-w-2xl px-4 py-8 text-center">
          <p className="text-sm font-semibold text-blue-600 dark:text-blue-400">{profile.name}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{t('title')}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('subtitle')}</p>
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
