'use client';

import { Link } from '@/lib/i18n/config';
import { cn } from '@/lib/utils/cn';

interface SpecialtyCardProps {
  name: string;
  nameAr?: string | null;
  icon: React.ReactNode;
  href: string;
  count?: number;
  active?: boolean;
  className?: string;
}

export function SpecialtyCard({
  name,
  nameAr,
  icon,
  href,
  count,
  active = false,
  className,
}: SpecialtyCardProps) {
  const displayName = nameAr ? `${name} / ${nameAr}` : name;
  return (
    <Link
      href={href}
      className={cn(
        'group flex flex-col items-center justify-center gap-2 rounded-xl border p-4 text-center transition-all duration-200',
        'border-slate-200 bg-white text-slate-700 shadow-sm hover:border-primary hover:text-primary dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-primary',
        active && 'border-primary bg-primary/5 text-primary shadow-primary/10',
        className,
      )}
      aria-label={displayName}
    >
      <div className={cn(
        'flex items-center justify-center rounded-lg p-2 transition-colors duration-200',
        'bg-slate-100 text-slate-600 group-hover:bg-primary group-hover:text-white dark:bg-slate-800 dark:text-slate-400 dark:group-hover:bg-primary dark:group-hover:text-white',
        active ? 'bg-primary text-white' : '',
      )}>
        {icon}
      </div>
      <h3 className="text-sm font-semibold leading-snug">{displayName}</h3>
      {count !== undefined && (
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-500 uppercase tracking-wider">
          {count}
        </span>
      )}
    </Link>
  );
}
