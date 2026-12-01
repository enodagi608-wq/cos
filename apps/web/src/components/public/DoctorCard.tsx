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
    <article className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 transition-all hover:border-[#0E7A8B]/40 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-[#3FA7B6]/40">
      <div className="flex items-center gap-3">
        {doctor.photo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={doctor.photo_url}
            alt={doctor.name}
            className="h-14 w-14 rounded-full border border-slate-200 object-cover dark:border-slate-700"
            loading="lazy"
          />
        ) : (
          <div
            className="flex h-14 w-14 items-center justify-center rounded-full text-lg font-bold text-white shadow-xs"
            style={{ backgroundColor: doctor.color || '#0E7A8B' }}
            aria-hidden="true"
          >
            {doctor.name.charAt(0)}
          </div>
        )}
        <div className="min-w-0">
          <h3 className="truncate font-semibold text-slate-900 dark:text-slate-100">{doctor.name}</h3>
          <p className="truncate text-sm text-slate-600 dark:text-slate-400">{doctor.specialty?.name ?? t('generalPractitioner')}</p>
          {doctor.years_experience !== null && doctor.years_experience !== undefined && (
            <p className="text-xs text-slate-400 dark:text-slate-500">
              {t('experienceYears', { years: doctor.years_experience })}
            </p>
          )}
        </div>
      </div>

      {doctor.languages.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Languages className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
          {doctor.languages.map(lang => (
            <span key={lang} className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {lang}
            </span>
          ))}
        </div>
      )}

      <Link
        href={`/clinic/${clinicSlug}/doctors/${doctor.id}`}
        className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#0E7A8B] hover:text-[#0B5E6B] dark:text-[#3FA7B6] dark:hover:text-[#3FA7B6]/80"
      >
        {t('viewProfile')}
        <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
      </Link>
    </article>
  );
}
