import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { CalendarCheck, Languages, Briefcase, Clock } from 'lucide-react';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getServiceClient } from '@/lib/supabase/service';
import { getPublicDoctorProfile } from '@/lib/public/doctor-profile';
import { generateSlots } from '@/lib/scheduling/slots';
import { addDays } from 'date-fns';
import { Link } from '@/lib/i18n/config';
import { WorkingHoursList } from '@/components/public/WorkingHoursList';
import { WaitlistCard } from '@/components/public/WaitlistCard';

export const revalidate = 60;

const NEXT_AVAILABLE_HORIZON_DAYS = 14;

interface DoctorPageProps {
  params: Promise<{ slug: string; doctorId: string }>;
}

function toDateStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

async function findNextAvailable(
  supabase: ReturnType<typeof getServiceClient>,
  clinicId: string,
  doctorId: string,
  services: { id: string; duration_minutes: number }[],
): Promise<{ date: string; start_time: string; service_id: string } | null> {
  if (services.length === 0) return null;

  const now = new Date();
  for (let i = 0; i < NEXT_AVAILABLE_HORIZON_DAYS; i += 1) {
    const day = addDays(now, i);
    const dateStr = toDateStr(day);

    for (const service of services) {
      const slots = await generateSlots(
        { doctorId, date: dateStr, clinicId, serviceDuration: service.duration_minutes },
        supabase,
      );
      const available = slots.find(s => s.available);
      if (available) return { date: dateStr, start_time: available.start_time, service_id: service.id };
    }
  }
  return null;
}

export async function generateMetadata({ params }: DoctorPageProps): Promise<Metadata> {
  const { slug, doctorId } = await params;
  const supabase = await createServerSupabaseClient();
  const profile = await getPublicDoctorProfile(supabase, slug, doctorId);

  if (!profile) return { title: 'Doctor not found' };

  const title = `${profile.name} — ${profile.specialty?.name ?? 'Doctor'} | ${profile.clinic?.name ?? 'COS'}`;
  return {
    title,
    description: profile.bio?.slice(0, 160) ?? `Book an appointment with ${profile.name}.`,
    alternates: { canonical: `/clinic/${slug}/doctors/${doctorId}` },
    openGraph: {
      title,
      description: profile.bio?.slice(0, 200),
      images: profile.photo_url ? [profile.photo_url] : undefined,
      type: 'profile',
    },
  };
}

export default async function DoctorPage({ params }: DoctorPageProps) {
  const { slug, doctorId } = await params;
  const t = await getTranslations('public.doctor');
  const supabase = await createServerSupabaseClient();
  const profile = await getPublicDoctorProfile(supabase, slug, doctorId);

  if (!profile) notFound();

  const serviceClient = getServiceClient();
  const nextAvailable = profile.clinic
    ? await findNextAvailable(
        serviceClient,
        profile.clinic.id,
        doctorId,
        profile.services.map(s => ({ id: s.id, duration_minutes: s.duration_minutes })),
      )
    : null;

  const bookHref = nextAvailable
    ? `/clinic/${slug}/book?doctor=${encodeURIComponent(doctorId)}&service=${encodeURIComponent(nextAvailable.service_id)}`
    : `/clinic/${slug}/book?doctor=${encodeURIComponent(doctorId)}`;

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16">
      <div className="mt-6 grid gap-6 lg:grid-cols-[320px_1fr]">
        {/* Profile card */}
        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          {profile.photo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.photo_url}
              alt={profile.name}
              className="mx-auto h-32 w-32 rounded-full border-4 border-slate-100 object-cover dark:border-slate-800"
            />
          ) : (
            <div
              className="mx-auto flex h-32 w-32 items-center justify-center rounded-full text-4xl font-bold text-white shadow-sm"
              style={{ backgroundColor: profile.color || '#0E7A8B' }}
              aria-hidden="true"
            >
              {profile.name.charAt(0)}
            </div>
          )}
          <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-slate-100">{profile.name}</h1>
          {profile.specialty && (
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{profile.specialty.name}</p>
          )}
          {profile.years_experience !== null && profile.years_experience !== undefined && (
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
              {t('experienceYears', { years: profile.years_experience })}
            </p>
          )}

          {profile.languages.length > 0 && (
            <div className="mt-4">
              <p className="flex items-center justify-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Languages className="h-3.5 w-3.5" aria-hidden="true" /> {t('languages')}
              </p>
              <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                {profile.languages.map(lang => (
                  <span key={lang} className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {lang}
                  </span>
                ))}
              </div>
            </div>
          )}

          <Link
            href={bookHref}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0E7A8B] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#0B5E6B]"
          >
            <CalendarCheck className="h-4 w-4" aria-hidden="true" />
            {t('bookAppointment')}
          </Link>

          {nextAvailable && (
            <p className="mt-3 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {t('nextAvailable', { date: nextAvailable.date, time: nextAvailable.start_time.slice(11, 16) })}
            </p>
          )}
        </aside>

        {/* Details */}
        <div className="space-y-6">
          {profile.bio && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900" aria-label={t('biography')}>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('biography')}</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-300">{profile.bio}</p>
            </section>
          )}

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900" aria-label={t('schedule')}>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Clock className="h-4 w-4 text-[#0E7A8B] dark:text-[#3FA7B6]" aria-hidden="true" /> {t('schedule')}
            </h2>
            <div className="mt-3">
              <WorkingHoursList hours={profile.working_hours} />
            </div>
          </section>

          {profile.services.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900" aria-label={t('services')}>
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Briefcase className="h-4 w-4 text-[#0E7A8B] dark:text-[#3FA7B6]" aria-hidden="true" /> {t('services')}
              </h2>
              <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {profile.services.map(service => (
                  <li key={service.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{service.name}</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500">
                        {t('durationMinutes', { minutes: service.duration_minutes })}
                      </p>
                    </div>
                    <Link
                      href={`/clinic/${slug}/book?doctor=${encodeURIComponent(doctorId)}&service=${encodeURIComponent(service.id)}`}
                      className="shrink-0 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#0E7A8B] transition-colors hover:bg-[#0E7A8B]/8 dark:border-slate-700 dark:text-[#3FA7B6] dark:hover:bg-[#0E7A8B]/15"
                    >
                      {t('bookThisService')}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {profile.services.length > 0 && (
            <WaitlistCard
              clinicSlug={slug}
              doctorId={doctorId}
              serviceId={profile.services[0]!.id}
              serviceName={profile.services[0]!.name}
            />
          )}
        </div>
      </div>
    </div>
  );
}
