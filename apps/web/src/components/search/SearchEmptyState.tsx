'use client';

import { MapPin, Search, Stethoscope, Building2, Briefcase } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils/cn';

interface SearchEmptyStateProps {
  query?: string;
  className?: string;
}

export function SearchEmptyState({ query, className }: SearchEmptyStateProps) {
  const suggestions = [
    { label: 'General Medicine', icon: <Stethoscope className="h-4 w-4" />, href: '/search?q=General%20Medicine&type=clinic' },
    { label: 'Dentistry', icon: <Building2 className="h-4 w-4" />, href: '/search?q=Dentistry&type=clinic' },
    { label: 'Pediatrics', icon: <Stethoscope className="h-4 w-4" />, href: '/search?q=Pediatrics&type=clinic' },
    { label: 'Cardiology', icon: <Briefcase className="h-4 w-4" />, href: '/search?q=Cardiology&type=clinic' },
  ];

  return (
    <div className={cn('flex flex-col items-center justify-center text-center py-20 px-6', className)}>
      <div className="flex h-24 w-24 items-center justify-center rounded-2xl bg-primary-subtle text-primary-dark shadow-sm mb-6">
        <Search className="h-10 w-10" />
      </div>
      <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
        No results found{query ? ` for “${query}”` : ''}
      </h2>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
        Try adjusting your search terms, location, or filters.
      </p>

      <div className="mt-10 w-full max-w-md grid grid-cols-2 gap-3">
        {suggestions.map((s) => (
          <Button
            key={s.label}
            asChild
            variant="outline"
            size="sm"
            className="flex flex-col items-center gap-2 text-sm text-slate-600 hover:text-primary dark:text-slate-300 dark:hover:text-primary px-3 py-3"
          >
            <a href={s.href} className="w-full flex flex-col items-center gap-2">
              {s.icon}
              <span className="leading-snug">{s.label}</span>
            </a>
          </Button>
        ))}
      </div>

      <div className="mt-10">
        <MapPin className="h-10 w-10 text-slate-400 mx-auto mb-3" />
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Cannot find what you need?{' '}
          <a href="/login" className="text-primary underline underline-offset-4 hover:text-primary-dark">
            Contact support
          </a>
        </p>
      </div>
    </div>
  );
}
