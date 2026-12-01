'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;

type DayId = (typeof days)[number];

interface DayHours {
  enabled: boolean;
  open: string;
  close: string;
}

const defaultSchedule: Record<DayId, DayHours> = {
  monday: { enabled: true, open: '09:00', close: '17:00' },
  tuesday: { enabled: true, open: '09:00', close: '17:00' },
  wednesday: { enabled: true, open: '09:00', close: '17:00' },
  thursday: { enabled: true, open: '09:00', close: '17:00' },
  friday: { enabled: false, open: '09:00', close: '17:00' },
  saturday: { enabled: true, open: '09:00', close: '17:00' },
  sunday: { enabled: true, open: '09:00', close: '17:00' },
};

export default function WorkingHoursPage() {
  const t = useTranslations();
  const router = useRouter();

  const [schedule, setSchedule] = useState<Record<DayId, DayHours>>(defaultSchedule);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const toggleDay = (day: DayId) => {
    setSchedule((prev) => ({
      ...prev,
      [day]: { ...prev[day]!, enabled: !prev[day]!.enabled },
    }));
  };

  const updateTime = (day: DayId, field: 'open' | 'close', value: string) => {
    setSchedule((prev) => ({
      ...prev,
      [day]: { ...prev[day]!, [field]: value },
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const workingHours = Object.entries(schedule)
        .filter(([, v]) => v.enabled)
        .map(([day, v]) => ({ day, open_time: v.open, close_time: v.close }));

      const res = await fetch('/api/working-hours', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workingHours }),
      });

      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { message?: string };
        setError(json.message || t('common.error'));
        return;
      }

      router.push('/onboarding/add-doctors');
    } catch {
      setError(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card
      className="border border-slate-200 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:shadow-none"
      title={t('onboarding.workingHours.title')}
      description={t('onboarding.workingHours.description')}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        {days.map((day) => (
          <div
            key={day}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
          >
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={schedule[day].enabled}
                onChange={() => toggleDay(day)}
                className="h-4 w-4 rounded border-slate-300 text-[#0E7A8B] focus:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800"
              />
              <span className="w-24 text-sm font-medium text-slate-900 dark:text-slate-100">
                {t(`onboarding.workingHours.days.${day}`)}
              </span>
            </label>
            {schedule[day].enabled && (
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  value={schedule[day].open}
                  onChange={(e) => updateTime(day, 'open', e.target.value)}
                  className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-sm text-slate-900 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <span className="text-slate-400">-</span>
                <input
                  type="time"
                  value={schedule[day].close}
                  onChange={(e) => updateTime(day, 'close', e.target.value)}
                  className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-sm text-slate-900 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            )}
          </div>
        ))}

        {error && (
          <p className="text-sm text-red-600 dark:text-red-400" role="alert">
            {error}
          </p>
        )}

        <div className="flex justify-between pt-2">
          <Button type="button" variant="ghost" onClick={() => router.push('/onboarding/clinic-info')}>
            {t('common.back')}
          </Button>
          <Button type="submit" loading={loading}>
            {t('common.next')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
