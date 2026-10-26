'use client';

import { useTranslations } from 'next-intl';

export interface WorkingHoursItem {
  day_of_week: number;
  start_time: string;
  end_time: string;
  is_active: boolean;
}

const DAY_LABELS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

export function WorkingHoursList({ hours }: { hours: WorkingHoursItem[] }) {
  const t = useTranslations('public.days');

  const sorted = [...hours].sort((a, b) => a.day_of_week - b.day_of_week);
  const week = Array.from({ length: 7 }, (_, day) => sorted.find(h => h.day_of_week === day));

  return (
    <ul className="space-y-1.5 text-sm">
      {week.map((item, day) => (
        <li key={day} className="flex items-center justify-between gap-2">
          <span className="text-slate-600 dark:text-slate-400">{t(DAY_LABELS[day] as keyof typeof t)}</span>
          <span className="font-medium text-slate-900 dark:text-slate-100" dir="ltr">
            {item && item.is_active
              ? `${item.start_time} – ${item.end_time}`
              : t('closed')}
          </span>
        </li>
      ))}
    </ul>
  );
}
