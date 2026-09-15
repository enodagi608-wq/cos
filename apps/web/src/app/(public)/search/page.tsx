'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { MapPin, Search, Stethoscope, Briefcase, Building2, Loader2 } from 'lucide-react';
import { Link } from '@/lib/i18n/config';

interface SearchResultItem {
  type: 'clinic' | 'doctor' | 'specialty' | 'service';
  id: string;
  name: string;
  name_ar?: string | null;
  clinic_slug?: string | null;
  clinic_name?: string | null;
  city?: string | null;
  address?: string | null;
  specialty?: string | null;
  duration_minutes?: number | null;
  price?: number | null;
}

function SearchInner() {
  const t = useTranslations('public.search');
  const searchParams = useSearchParams();

  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [location, setLocation] = useState(searchParams.get('location') ?? '');
  const [type, setType] = useState<string>('all');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const runSearch = useCallback(async (q: string, loc: string, searchType: string) => {
    setLoading(true);
    setSearched(true);
    try {
      const params = new URLSearchParams({ q, type: searchType });
      if (loc) params.set('location', loc);
      const res = await fetch(`/api/public/search?${params.toString()}`);
      const json = await res.json();
      if (res.ok) {
        setResults(json.data ?? []);
        setTotal(json.total ?? 0);
      } else {
        setResults([]);
        setTotal(0);
      }
    } catch {
      setResults([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initial = searchParams.get('q');
    if (initial) {
      void runSearch(initial, searchParams.get('location') ?? '', 'all');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(query, location, type);
  };

  const iconFor = (itemType: string) => {
    if (itemType === 'clinic') return <Building2 className="h-5 w-5 text-[#2563EB]" aria-hidden="true" />;
    if (itemType === 'doctor') return <Stethoscope className="h-5 w-5 text-[#2563EB]" aria-hidden="true" />;
    if (itemType === 'service') return <Briefcase className="h-5 w-5 text-[#2563EB]" aria-hidden="true" />;
    return <MapPin className="h-5 w-5 text-[#2563EB]" aria-hidden="true" />;
  };

  const hrefFor = (item: SearchResultItem): string => {
    if (item.type === 'clinic') return `/clinic/${item.clinic_slug}`;
    if (item.type === 'doctor') return `/clinic/${item.clinic_slug}/doctors/${item.id}`;
    if (item.type === 'service') return `/clinic/${item.clinic_slug}/book?service=${encodeURIComponent(item.id)}`;
    return '/search';
  };

  const inputClass =
    'w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20';

  return (
    <div className="mx-auto max-w-3xl px-4 pb-16">
      <div className="mt-8 text-center">
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">{t('title')}</h1>
        <p className="mt-1 text-sm text-[#64748B]">{t('subtitle')}</p>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" aria-hidden="true" />
            <input
              type="search"
              className={`${inputClass} ps-9`}
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={t('queryPlaceholder')}
              aria-label={t('query')}
            />
          </div>
          <div className="relative sm:w-56">
            <MapPin className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" aria-hidden="true" />
            <input
              type="text"
              className={`${inputClass} ps-9`}
              value={location}
              onChange={e => setLocation(e.target.value)}
              placeholder={t('locationPlaceholder')}
              aria-label={t('location')}
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="rounded-xl bg-[#2563EB] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-60"
          >
            {t('search')}
          </button>
        </div>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('typeLabel')}>
          {(['all', 'clinic', 'doctor', 'specialty', 'service'] as const).map(value => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={type === value}
              onClick={() => { setType(value); void runSearch(query, location, value); }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                type === value ? 'bg-[#2563EB] text-white' : 'bg-[#F1F5F9] text-[#64748B] hover:bg-[#E2E8F0]'
              }`}
            >
              {t(`type.${value}`)}
            </button>
          ))}
        </div>
      </form>

      {loading && (
        <div className="mt-10 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" aria-label={t('loading')} />
        </div>
      )}

      {!loading && searched && results.length === 0 && (
        <div className="mt-10 text-center">
          <p className="text-sm text-[#64748B]">{t('noResults')}</p>
        </div>
      )}

      {!loading && results.length > 0 && (
        <>
          <p className="mt-6 text-xs text-[#94A3B8]">{t('resultsCount', { count: total })}</p>
          <ul className="mt-3 divide-y divide-[#F1F5F9] rounded-2xl border border-[#E2E8F0]">
            {results.map((item, idx) => (
              <li key={`${item.type}-${item.id}-${idx}`}>
                <Link
                  href={hrefFor(item)}
                  className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-[#F8FAFC]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF]">
                    {iconFor(item.type)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-[#0F172A]">{item.name}</span>
                    <span className="block truncate text-xs text-[#64748B]">
                      {t(`type.${item.type}`)}
                      {item.clinic_name ? ` · ${item.clinic_name}` : ''}
                      {item.city ? ` · ${item.city}` : ''}
                      {item.duration_minutes ? ` · ${t('durationMinutes', { minutes: item.duration_minutes })}` : ''}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={null}>
      <SearchInner />
    </Suspense>
  );
}
