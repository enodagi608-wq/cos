import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getPublicClinicProfile } from '@/lib/public/profile';
import { BookingWizard } from '@/components/public/BookingWizard';

export const revalidate = 60;

interface BookPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    specialty?: string;
    doctor?: string;
    service?: string;
    urgency?: string;
    suggested_duration?: string;
    notes?: string;
  }>;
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

  const initialUrgency =
    sp.urgency === 'urgent' || sp.urgency === 'priority' || sp.urgency === 'routine'
      ? sp.urgency
      : undefined;
  const parsedDuration = sp.suggested_duration ? Number(sp.suggested_duration) : NaN;
  const initialSuggestedDuration =
    Number.isFinite(parsedDuration) && parsedDuration >= 10 && parsedDuration <= 180
      ? Math.round(parsedDuration)
      : undefined;
  const initialNotes = typeof sp.notes === 'string' && sp.notes.trim() ? sp.notes.trim().slice(0, 1000) : undefined;

  return (
    <div>
      <div className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="mx-auto max-w-2xl px-4 py-8 text-center">
          <p className="text-sm font-semibold text-[#0E7A8B] dark:text-[#3FA7B6]">{profile.name}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{t('title')}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('subtitle')}</p>
        </div>
      </div>
      <BookingWizard
        clinicSlug={slug}
        initialSpecialtyId={sp.specialty}
        initialDoctorId={sp.doctor}
        initialServiceId={sp.service}
        initialUrgency={initialUrgency}
        initialSuggestedDuration={initialSuggestedDuration}
        initialNotes={initialNotes}
      />
    </div>
  );
}
