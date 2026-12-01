'use client';

import { Star, MapPin, Clock } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils/cn';
import { Link } from '@/lib/i18n/config';

export interface SearchCardResult {
  type: 'clinic' | 'doctor' | 'specialty' | 'service';
  id: string;
  name: string;
  name_ar?: string | null;
  city?: string | null;
  area?: string | null;
  governorate?: string | null;
  address?: string | null;
  specialty?: string | null;
  rating?: number | null;
  review_count?: number | null;
  price?: number | null;
  duration_minutes?: number | null;
  distance_km?: number | null;
  verified?: boolean;
  image_url?: string | null;
  clinic_slug?: string | null;
  clinic_name?: string | null;
}

interface ClinicCardProps {
  result: SearchCardResult;
}

export function ClinicCard({ result }: ClinicCardProps) {
  const displayName = result.name_ar ? `${result.name} / ${result.name_ar}` : result.name;
  const subtitle = result.specialty || result.city || '';
  const href = result.clinic_slug
    ? `/clinic/${result.clinic_slug}`
    : result.type === 'doctor' && result.clinic_slug
      ? `/clinic/${result.clinic_slug}/doctors/${result.id}`
      : '/search';

  return (
    <article
      className={cn(
        'group relative flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:shadow-md hover:-translate-y-1 hover:border-primary/30',
        'dark:border-slate-800 dark:bg-slate-900 dark:hover:border-primary/20',
      )}
    >
      <div className="absolute top-4 left-4 z-10">
        {result.verified ? (
          <Badge variant="primary" size="xs" className="flex items-center gap-1">
            <span className="h-3 w-3 flex-shrink-0 text-[10px]">Verified</span>
          </Badge>
        ) : null}
      </div>

      <div className="aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-slate-100 mb-4 group-hover:border-primary/50 dark:border-slate-800 dark:bg-slate-800">
        {result.image_url ? (
          <img src={result.image_url} alt={displayName} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="h-full w-full flex items-center justify-center text-slate-400">
            <Building2Icon className="h-8 w-8" />
          </div>
        )}
      </div>

      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug group-hover:text-primary transition-colors">
        {displayName}
      </h3>

      {subtitle && (
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 truncate">{subtitle}</p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {result.rating != null && (
          <div className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-600 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-500" aria-hidden="true" />
            <span>{result.rating.toFixed(1)}</span>
            {result.review_count != null && (
              <span className="text-slate-400">({result.review_count})</span>
            )}
          </div>
        )}
        {result.price != null && (
          <span className="ml-auto text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
            ${result.price} USD
          </span>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 text-sm text-slate-500 dark:text-slate-400">
        {(result.area || result.city) && (
          <span className="flex items-center gap-1 min-w-0">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{[result.area || result.city, 'Lebanon'].filter(Boolean).join(', ')}</span>
          </span>
        )}
        {result.distance_km != null ? (
          <span className="shrink-0 text-xs font-medium tabular-nums text-[#0E7A8B] dark:text-[#3FA7B6]">
            {result.distance_km} km
          </span>
        ) : result.duration_minutes != null ? (
          <span className="flex items-center gap-1 shrink-0">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {result.duration_minutes} min
          </span>
        ) : null}
      </div>

      <Link
        href={href}
        className="mt-4 block w-full rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs font-semibold text-center text-primary transition-colors hover:bg-primary/10 dark:border-primary/50 dark:bg-primary/10 dark:text-primary dark:hover:bg-primary/20"
      >
        Book appointment
      </Link>
    </article>
  );
}

function Building2Icon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M22 12V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7l-3 3v5a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-5z" />
      <path d="M10 20H4a1 1 0 0 0-1 1v3a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-3a1 1 0 0 0-1-1h-6" />
    </svg>
  );
}
