'use client';

import { SearchCardResult } from './ClinicCard';
import { ClinicCard } from './ClinicCard';
import { cn } from '@/lib/utils/cn';
import { Skeleton } from '@/components/ui/Skeleton';

interface SearchGridProps {
  results: SearchCardResult[];
  loading?: boolean;
  skeletonCount?: number;
  className?: string;
}

export function SearchGrid({
  results,
  loading = false,
  skeletonCount = 6,
  className,
}: SearchGridProps) {
  if (loading) {
    return (
      <div className={cn('grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4', className)}>
        {Array.from({ length: skeletonCount }).map((_, i) => (
          <SearchCardSkeleton key={i} />
        ))}
      </div>
    );
  }

  if (results.length === 0) {
    return null;
  }

  return (
    <div className={cn('grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4', className)}>
      {results.map((result) => (
        <ClinicCard key={result.id} result={result} />
      ))}
    </div>
  );
}

function SearchCardSkeleton() {
  return (
    <article className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="aspect-[4/3] rounded-xl overflow-hidden bg-slate-100 mb-4 dark:bg-slate-800">
        <Skeleton variant="rectangular" className="h-full w-full" />
      </div>
      <div className="space-y-2">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
      </div>
      <div className="mt-3 flex items-center gap-2">
        <div className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2 py-1 h-6 dark:border-slate-700 dark:bg-slate-800">
          <Skeleton className="h-3 w-1/3 rounded-full" />
        </div>
        <Skeleton className="ml-auto h-6 w-24 rounded-full" />
      </div>
      <div className="mt-3 flex items-center gap-2">
        <Skeleton className="h-3 w-1/3 rounded-full" />
        <Skeleton className="h-3 w-1/4 rounded-full" />
      </div>
      <div className="mt-4 h-10 w-full rounded-full" />
    </article>
  );
}
