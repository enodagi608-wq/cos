'use client';

import { useCallback, useRef, useState } from 'react';
import { Search, MapPin, Loader2 } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils/cn';
import { useTranslations } from 'next-intl';
import { useRouter, useSearchParams } from 'next/navigation';

export interface SearchBarProps {
  className?: string;
  initialQuery?: string;
  initialLocation?: string;
  onSearch?: (params: { q: string; location: string }) => void;
}

export function SearchBar({
  className,
  initialQuery,
  initialLocation,
  onSearch,
}: SearchBarProps) {
  const t = useTranslations('public.search');
  const router = useRouter();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(initialQuery ?? searchParams.get('q') ?? '');
  const [location, setLocation] = useState(initialLocation ?? searchParams.get('location') ?? '');
  const [submitting, setSubmitting] = useState(false);

  const formRef = useRef<HTMLFormElement>(null);

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      setSubmitting(true);
      if (onSearch) {
        onSearch({ q: query, location });
      } else {
        const params = new URLSearchParams();
        if (query) params.set('q', query);
        if (location) params.set('area', location);
        router.push(`/search?${params.toString()}`);
      }
      setSubmitting(false);
    },
    [query, location, router, onSearch],
  );

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className={cn(
        'flex flex-col gap-3 sm:flex-row sm:items-end',
        className,
      )}
      noValidate
    >
      <div className="relative flex-1">
        <Search className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
        <Input
          id="search-query"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('queryPlaceholder')}
          leftIcon={false}
          className="pl-10 text-base"
        />
      </div>

      <div className="relative flex-1 sm:w-56">
        <MapPin className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
        <Input
          id="search-location"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder={t('locationPlaceholder')}
          leftIcon={false}
          list="lebanon-search-areas"
          className="pl-10 text-base"
        />
        <datalist id="lebanon-search-areas">
          <option value="Hamra, Beirut" />
          <option value="Achrafieh, Beirut" />
          <option value="Hazmieh" />
          <option value="Jounieh" />
          <option value="Jbeil (Byblos)" />
          <option value="Tripoli" />
          <option value="Sidon (Saida)" />
          <option value="Zahle" />
        </datalist>
      </div>

      <div className="flex items-end gap-2 sm:flex-col sm:w-auto sm:items-stretch">
        <Button
          type="submit"
          variant="primary"
          className="w-full sm:w-auto px-6"
          disabled={submitting}
        >
          {submitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
          {t('search')}
        </Button>
      </div>
    </form>
  );
}
