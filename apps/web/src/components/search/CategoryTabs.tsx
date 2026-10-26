'use client';

import { Building2, Stethoscope, MapPin, Briefcase, Grid } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils/cn';
import { useTranslations } from 'next-intl';
import { Link } from '@/lib/i18n/config';

type Category = 'all' | 'clinic' | 'doctor' | 'specialty' | 'service';

const ICONS: Record<Category, React.ElementType> = {
  all: Grid,
  clinic: Building2,
  doctor: Stethoscope,
  specialty: MapPin,
  service: Briefcase,
};

interface CategoryTabsProps {
  active: Category;
  className?: string;
}

export function CategoryTabs({ active, className }: CategoryTabsProps) {
  const t = useTranslations('public.search');

  const categories: Category[] = ['all', 'clinic', 'doctor', 'specialty', 'service'];

  return (
    <div
      className={cn(
        'inline-flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900',
        className,
      )}
      role="tablist"
      aria-label={t('typeLabel')}
    >
      {categories.map((cat) => {
        const isActive = active === cat;
        const Icon = ICONS[cat];
        return (
          <Button
            key={cat}
            asChild
            variant={isActive ? 'primary' : 'secondary'}
            size="sm"
            className={cn(
              'rounded-lg text-sm font-medium whitespace-nowrap',
              !isActive && 'hover:text-slate-900 dark:hover:text-slate-100',
            )}
          >
              <Link
              href={`/search?type=${cat}`}
              className="flex items-center gap-2 px-3 py-2"
              role="tab"
              aria-selected={isActive}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{t(`type.${cat}`)}</span>
            </Link>
          </Button>
        );
      })}
    </div>
  );
}
