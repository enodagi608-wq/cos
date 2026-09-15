import { useTranslations } from 'next-intl';
import { ArrowRight, Languages } from 'lucide-react';
import { Link } from '@/lib/i18n/config';

export interface PublicDoctor {
  id: string;
  name: string;
  photo_url: string | null;
  bio: string | null;
  years_experience: number | null;
  languages: string[];
  color: string;
  specialty: { id: string; name: string; name_ar: string | null } | null;
}

export function DoctorCard({ clinicSlug, doctor }: { clinicSlug: string; doctor: PublicDoctor }) {
  const t = useTranslations('public.doctor');

  return (
    <article className="flex flex-col rounded-2xl border border-[#E2E8F0] p-4 transition-shadow hover:shadow-md">
      <div className="flex items-center gap-3">
        {doctor.photo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={doctor.photo_url}
            alt={doctor.name}
            className="h-14 w-14 rounded-full border border-[#E2E8F0] object-cover"
            loading="lazy"
          />
        ) : (
          <div
            className="flex h-14 w-14 items-center justify-center rounded-full text-lg font-bold text-white"
            style={{ backgroundColor: doctor.color || '#2563EB' }}
            aria-hidden="true"
          >
            {doctor.name.charAt(0)}
          </div>
        )}
        <div className="min-w-0">
          <h3 className="truncate font-semibold text-[#0F172A]">{doctor.name}</h3>
          <p className="truncate text-sm text-[#64748B]">{doctor.specialty?.name ?? t('generalPractitioner')}</p>
          {doctor.years_experience !== null && doctor.years_experience !== undefined && (
            <p className="text-xs text-[#94A3B8]">
              {t('experienceYears', { years: doctor.years_experience })}
            </p>
          )}
        </div>
      </div>

      {doctor.languages.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Languages className="h-3.5 w-3.5 text-[#94A3B8]" aria-hidden="true" />
          {doctor.languages.map(lang => (
            <span key={lang} className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[11px] text-[#64748B]">
              {lang}
            </span>
          ))}
        </div>
      )}

      <Link
        href={`/clinic/${clinicSlug}/doctors/${doctor.id}`}
        className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#2563EB] hover:text-[#1D4ED8]"
      >
        {t('viewProfile')}
        <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
      </Link>
    </article>
  );
}
