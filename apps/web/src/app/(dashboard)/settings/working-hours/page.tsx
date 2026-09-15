'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/providers/AuthProvider';
import { can } from '@/lib/permissions/roles';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Toast } from '@/components/ui/Toast';
import { Skeleton, CardSkeleton } from '@/components/ui/Skeleton';
import { bulkWorkingHoursSchema } from '@/lib/validators/clinic';
import { Calendar, AlertCircle } from 'lucide-react';

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

interface DayHours {
  day_of_week: number;
  start_time: string;
  end_time: string;
  is_active: boolean;
}

const defaultHours: DayHours[] = DAY_NAMES.map((_, i) => ({
  day_of_week: i,
  start_time: '09:00',
  end_time: '17:00',
  is_active: i === 0 || i === 6 ? false : true,
}));

export default function WorkingHoursPage() {
  const t = useTranslations();
  const { profile } = useAuth();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [clinicId, setClinicId] = useState<string | null>(null);
  const [schedule, setSchedule] = useState<DayHours[]>(defaultHours);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<{ open: boolean; title: string; description?: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const permission = profile ? can(profile.role) : null;
  const canEdit = permission?.manage('clinic') ?? false;

  useEffect(() => {
    if (!profile?.clinic_id) {
      setLoading(false);
      return;
    }

    setClinicId(profile.clinic_id);

    fetch(`/api/clinics/${profile.clinic_id}/working-hours`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setSchedule(
            DAY_NAMES.map((_, i) => {
              const existing = data.find((d: DayHours) => d.day_of_week === i);
              return existing ?? { day_of_week: i, start_time: '09:00', end_time: '17:00', is_active: false };
            }),
          );
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [profile]);

  const updateDay = (dayOfWeek: number, field: keyof DayHours, value: boolean | string) => {
    setSchedule((prev) =>
      prev.map((d) => (d.day_of_week === dayOfWeek ? { ...d, [field]: value } : d)),
    );
    setValidationErrors((prev) => {
      const next = { ...prev };
      delete next[`day_${dayOfWeek}`];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clinicId) return;

    const errors: Record<string, string> = {};
    for (const day of schedule) {
      if (day.is_active) {
        if (day.end_time <= day.start_time) {
          errors[`day_${day.day_of_week}`] = 'End time must be after start time';
        }
      }
    }

    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors);
      return;
    }

    const activeDays = schedule.filter((d) => d.is_active);
    if (activeDays.length === 0) {
      setValidationErrors({ global: 'At least one day must be active' });
      return;
    }

    const parsed = bulkWorkingHoursSchema.safeParse({ workingHours: schedule });
    if (!parsed.success) {
      setToast({ open: true, title: t('common.error'), description: 'Validation failed', variant: 'error' });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/clinics/${clinicId}/working-hours`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setToast({ open: true, title: 'Working hours saved successfully', variant: 'success' });
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <Skeleton className="h-8 w-48" />
          <Skeleton className="mt-1 h-4 w-64" />
        </div>
        <CardSkeleton />
      </div>
    );
  }

  if (!canEdit) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">Working Hours</h1>
        </div>
        <Card className="py-8 text-center">
          <Calendar className="mx-auto mb-3 h-10 w-10 text-[#64748B]" />
          <p className="text-sm text-[#64748B]">You do not have permission to manage working hours.</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">Working Hours</h1>
        <p className="text-sm text-[#64748B]">Set your clinic&apos;s operating hours for each day of the week</p>
      </div>

      <Card>
        <form onSubmit={handleSubmit} className="space-y-3">
          {schedule.map((day) => (
            <div
              key={day.day_of_week}
              className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E2E8F0] p-3"
            >
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={day.is_active}
                  onChange={(e) => updateDay(day.day_of_week, 'is_active', e.target.checked)}
                  className="h-4 w-4 rounded border-[#E2E8F0] text-[#2563EB]"
                />
                <span className="w-28 text-sm font-medium text-[#0F172A]">
                  {t(`onboarding.workingHours.days.${DAY_NAMES[day.day_of_week]}`)}
                </span>
              </label>

              {day.is_active && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="time"
                    value={day.start_time}
                    onChange={(e) => updateDay(day.day_of_week, 'start_time', e.target.value)}
                    className="h-9 rounded-xl border border-[#E2E8F0] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                  />
                  <span className="text-[#64748B]">—</span>
                  <input
                    type="time"
                    value={day.end_time}
                    onChange={(e) => updateDay(day.day_of_week, 'end_time', e.target.value)}
                    className="h-9 rounded-xl border border-[#E2E8F0] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                  />
                </div>
              )}

              {validationErrors[`day_${day.day_of_week}`] && (
                <p className="w-full text-xs text-[#EF4444]">{validationErrors[`day_${day.day_of_week}`]}</p>
              )}
            </div>
          ))}

          {validationErrors.global && (
            <div className="flex items-center gap-2 rounded-xl bg-[#FEF2F2] p-3 text-sm text-[#EF4444]">
              <AlertCircle className="h-4 w-4" />
              {validationErrors.global}
            </div>
          )}

          <div className="flex justify-end border-t border-[#E2E8F0] pt-4">
            <Button type="submit" loading={saving}>
              Save Working Hours
            </Button>
          </div>
        </form>
      </Card>

      <Toast
        open={toast.open}
        onOpenChange={(open) => setToast((prev) => ({ ...prev, open }))}
        title={toast.title}
        description={toast.description}
        variant={toast.variant}
      />
    </div>
  );
}
