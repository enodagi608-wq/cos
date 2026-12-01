'use client';

import { useTranslations } from 'next-intl';
import { ArrowRight, Clock } from 'lucide-react';
import { Link } from '@/lib/i18n/config';

export interface PublicService {
  id: string;
  name: string;
  name_ar: string | null;
  description: string | null;
  duration_minutes: number;
  price: number | null;
  color: string | null;
}

function formatPrice(price: number | null): string {
  if (price === null || price === undefined) return '';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(price);
}

export function ClinicServices({ clinicSlug, services }: { clinicSlug: string; services: PublicService[] }) {
  const t = useTranslations('public.clinic');

  if (services.length === 0) {
    return <p className="text-sm text-[#94A3B8]">{t('noServices')}</p>;
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {services.map(service => (
        <Link
          key={service.id}
          href={`/clinic/${clinicSlug}/book?service=${encodeURIComponent(service.id)}`}
          className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 transition-all hover:border-[#0E7A8B]/40 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-[#3FA7B6]/40 dark:hover:bg-slate-800/60"
        >
          <div className="min-w-0">
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">{service.name}</h3>
            {service.description && (
              <p className="mt-0.5 line-clamp-1 text-sm text-slate-500 dark:text-slate-400">{service.description}</p>
            )}
            <p className="mt-1.5 flex items-center gap-1 text-xs text-slate-400 dark:text-slate-500">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {t('durationMinutes', { minutes: service.duration_minutes })}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {formatPrice(service.price) && (
              <span className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">{formatPrice(service.price)}</span>
            )}
            <ArrowRight className="h-4 w-4 text-slate-400 transition-colors group-hover:text-[#0E7A8B] dark:text-slate-500 dark:group-hover:text-[#3FA7B6] rtl:rotate-180" aria-hidden="true" />
          </div>
        </Link>
      ))}
    </div>
  );
}
