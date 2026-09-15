import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { MapPin, Phone, MessageCircle, Mail, Clock, Star, Users, Briefcase, Languages } from 'lucide-react';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getPublicClinicProfile } from '@/lib/public/profile';
import { Link } from '@/lib/i18n/config';
import { WorkingHoursList } from '@/components/public/WorkingHoursList';
import { DoctorCard } from '@/components/public/DoctorCard';
import { ClinicServices } from '@/components/public/ClinicServices';

export const revalidate = 60;

interface ClinicPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: ClinicPageProps): Promise<Metadata> {
  const { slug } = await params;
  const supabase = await createServerSupabaseClient();
  const profile = await getPublicClinicProfile(supabase, slug);

  if (!profile) return { title: 'Clinic not found' };

  const title = `${profile.name} — ${profile.city ?? ''} | COS`;
  return {
    title,
    description: profile.about?.slice(0, 160) ?? `${profile.name} — book an appointment online.`,
    alternates: { canonical: `/clinic/${profile.slug}` },
    openGraph: {
      title,
      description: profile.about?.slice(0, 200),
      images: profile.cover_image_url ? [profile.cover_image_url] : undefined,
      type: 'website',
    },
  };
}

export default async function ClinicPage({ params }: ClinicPageProps) {
  const { slug } = await params;
  const t = await getTranslations('public.clinic');
  const supabase = await createServerSupabaseClient();
  const profile = await getPublicClinicProfile(supabase, slug);

  if (!profile) notFound();

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16">
      {/* Cover */}
      <div className="relative mt-4 h-44 overflow-hidden rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#7C3AED] sm:h-60">
        {profile.cover_image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={profile.cover_image_url}
            alt={profile.name}
            className="h-full w-full object-cover"
            loading="eager"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-4xl font-bold text-white/60">
            {profile.name.charAt(0)}
          </div>
        )}
      </div>

      {/* Header */}
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-center gap-4">
          {profile.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.logo_url}
              alt={`${profile.name} logo`}
              className="h-16 w-16 rounded-xl border border-[#E2E8F0] bg-white object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-[#2563EB] text-xl font-bold text-white">
              {profile.name.charAt(0)}
            </div>
          )}
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">{profile.name}</h1>
            {profile.rating.average !== null && (
              <p className="mt-0.5 flex items-center gap-1 text-sm text-[#64748B]">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden="true" />
                <span className="font-semibold text-[#0F172A]">{profile.rating.average}</span>
                <span>({profile.rating.count})</span>
              </p>
            )}
            <p className="mt-0.5 flex items-center gap-1 text-sm text-[#64748B]">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              {[profile.address, profile.city, profile.country].filter(Boolean).join(', ')}
            </p>
          </div>
        </div>
        <Link
          href={`/clinic/${profile.slug}/book`}
          className="inline-flex items-center justify-center rounded-xl bg-[#2563EB] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8]"
        >
          {t('bookNow')}
        </Link>
      </div>

      {/* Contact + Hours */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <section className="rounded-2xl border border-[#E2E8F0] p-4" aria-label={t('contact')}>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
            <Phone className="h-4 w-4 text-[#2563EB]" aria-hidden="true" /> {t('contact')}
          </h2>
          <ul className="mt-3 space-y-2 text-sm text-[#475569]">
            {profile.phone && (
              <li className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
                <a href={`tel:${profile.phone}`} dir="ltr" className="hover:text-[#2563EB]">{profile.phone}</a>
              </li>
            )}
            {profile.whatsapp_phone && (
              <li className="flex items-center gap-2">
                <MessageCircle className="h-4 w-4 text-[#22C55E]" aria-hidden="true" />
                <a
                  href={`https://wa.me/${profile.whatsapp_phone.replace(/[^0-9]/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  dir="ltr"
                  className="hover:text-[#22C55E]"
                >
                  {profile.whatsapp_phone}
                </a>
              </li>
            )}
            {profile.email && (
              <li className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
                <a href={`mailto:${profile.email}`} dir="ltr" className="break-all hover:text-[#2563EB]">{profile.email}</a>
              </li>
            )}
          </ul>
        </section>

        <section className="rounded-2xl border border-[#E2E8F0] p-4" aria-label={t('workingHours')}>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
            <Clock className="h-4 w-4 text-[#2563EB]" aria-hidden="true" /> {t('workingHours')}
          </h2>
          <div className="mt-3">
            <WorkingHoursList hours={profile.working_hours} />
          </div>
        </section>

        <section className="rounded-2xl border border-[#E2E8F0] p-4" aria-label={t('map')}>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
            <MapPin className="h-4 w-4 text-[#2563EB]" aria-hidden="true" /> {t('location')}
          </h2>
          <div className="mt-3 flex aspect-[4/3] w-full flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] text-center">
            <MapPin className="h-8 w-8 text-[#94A3B8]" aria-hidden="true" />
            <p className="mt-2 px-4 text-xs text-[#64748B]">
              {[profile.address, profile.city].filter(Boolean).join(', ')}
            </p>
            <p className="mt-1 text-[11px] text-[#94A3B8]">{t('mapComingSoon')}</p>
          </div>
        </section>
      </div>

      {/* About */}
      {profile.about && (
        <section className="mt-6 rounded-2xl border border-[#E2E8F0] p-4" aria-label={t('about')}>
          <h2 className="text-sm font-semibold text-[#0F172A]">{t('about')}</h2>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#475569]">{profile.about}</p>
        </section>
      )}

      {/* Languages */}
      {profile.languages.length > 0 && (
        <section className="mt-6" aria-label={t('languages')}>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
            <Languages className="h-4 w-4 text-[#2563EB]" aria-hidden="true" /> {t('languages')}
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {profile.languages.map(lang => (
              <span key={lang} className="rounded-full bg-[#F1F5F9] px-3 py-1 text-xs font-medium text-[#475569]">
                {lang}
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Specialties */}
      {profile.specialties.length > 0 && (
        <section className="mt-6" aria-label={t('specialties')}>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
            <Briefcase className="h-4 w-4 text-[#2563EB]" aria-hidden="true" /> {t('specialties')}
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {profile.specialties.map(s => (
              <Link
                key={s.id}
                href={`/clinic/${profile.slug}/book?specialty=${encodeURIComponent(s.id)}`}
                className="rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-medium text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE]"
              >
                {s.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Doctors */}
      <section className="mt-8" aria-label={t('doctors')}>
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
          <Users className="h-4 w-4 text-[#2563EB]" aria-hidden="true" /> {t('doctors')}
        </h2>
        {profile.doctors.length === 0 ? (
          <p className="mt-3 text-sm text-[#94A3B8]">{t('noDoctors')}</p>
        ) : (
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {profile.doctors.map(doctor => (
              <DoctorCard key={doctor.id} clinicSlug={profile.slug} doctor={doctor} />
            ))}
          </div>
        )}
      </section>

      {/* Services */}
      <section className="mt-8" aria-label={t('services')}>
        <h2 className="text-sm font-semibold text-[#0F172A]">{t('services')}</h2>
        <div className="mt-3">
          <ClinicServices clinicSlug={profile.slug} services={profile.services} />
        </div>
      </section>
    </div>
  );
}
