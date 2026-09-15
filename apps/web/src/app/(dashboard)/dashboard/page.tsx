'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { BarChart } from '@/components/ui/BarChart';
import { Skeleton } from '@/components/ui/Skeleton';
import { Calendar, Clock, UserRound, Users, Stethoscope, ArrowRight, BarChart3, CircleDollarSign } from 'lucide-react';

interface DashboardSummary {
  clinic: { name: string; timezone: string };
  today: {
    appointments: number;
    completed: number;
    cancelled: number;
    no_show: number;
    waiting: number;
    new_patients: number;
    revenue: number;
  };
  month: { appointments: number; revenue: number; new_patients: number };
  trend14: Array<{ date: string; appointments: number; revenue: number }>;
  waitlist_count: number;
  upcoming: Array<{
    id: string;
    appointment_number: string;
    start_time: string;
    status: string;
    patient_name: string;
    doctor_name: string;
    doctor_color: string | null;
  }>;
  top_doctors: Array<{ name: string; appointments: number }>;
  currency: string;
}

function StatCard({
  label,
  value,
  icon,
  accent,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  accent: string;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-[#64748B]">{label}</p>
          <p className="mt-2 text-2xl font-bold text-[#0F172A]">{value}</p>
        </div>
        <div className={`rounded-xl p-2.5 ${accent}`}>{icon}</div>
      </div>
    </Card>
  );
}

export default function DashboardPage() {
  const t = useTranslations('dashboard');
  const router = useRouter();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(false);
      const res = await fetch('/api/analytics/summary', { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load summary');
      setSummary((await res.json()) as DashboardSummary);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const money = (value: number): string => {
    const currency = summary?.currency ?? 'USD';
    return new Intl.NumberFormat('en', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value);
  };

  const statusLabel = (status: string): string => {
    const key = `status.${status}`;
    const label = t.has(key) ? t(key) : status;
    return label;
  };

  if (!summary && !error) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">{t('title')}</h1>
          <p className="text-sm text-[#64748B]">{t('subtitle')}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">{t('title')}</h1>
          <p className="text-sm text-[#64748B]">{t('subtitle')}</p>
        </div>
        <Card>
          <p className="text-sm text-[#B91C1C]">{t('errors.loadFailed')}</p>
        </Card>
      </div>
    );
  }

  const s = summary as DashboardSummary;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">{t('title')}</h1>
        <p className="text-sm text-[#64748B]">
          {t('subtitle')} · {s.clinic.name}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t('todayAppointments')}
          value={String(s.today.appointments)}
          icon={<Calendar className="h-5 w-5 text-[#2563EB]" />}
          accent="bg-blue-50"
        />
        <StatCard
          label={t('waiting')}
          value={String(s.today.waiting)}
          icon={<Users className="h-5 w-5 text-[#D97706]" />}
          accent="bg-amber-50"
        />
        <StatCard
          label={t('completedToday')}
          value={String(s.today.completed)}
          icon={<Clock className="h-5 w-5 text-[#059669]" />}
          accent="bg-emerald-50"
        />
        <StatCard
          label={t('revenueToday')}
          value={money(s.today.revenue)}
          icon={<CircleDollarSign className="h-5 w-5 text-[#7C3AED]" />}
          accent="bg-violet-50"
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t('monthlyAppointments')}
          value={String(s.month.appointments)}
          icon={<BarChart3 className="h-5 w-5 text-[#2563EB]" />}
          accent="bg-blue-50"
        />
        <StatCard
          label={t('monthlyRevenue')}
          value={money(s.month.revenue)}
          icon={<CircleDollarSign className="h-5 w-5 text-[#7C3AED]" />}
          accent="bg-violet-50"
        />
        <StatCard
          label={t('newPatientsMonth')}
          value={String(s.month.new_patients)}
          icon={<UserRound className="h-5 w-5 text-[#059669]" />}
          accent="bg-emerald-50"
        />
        <StatCard
          label={t('waitlistCount')}
          value={String(s.waitlist_count)}
          icon={<Users className="h-5 w-5 text-[#D97706]" />}
          accent="bg-amber-50"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={t('appointmentsTrend')}>
          <BarChart
            data={s.trend14.map((d) => ({ label: d.date.slice(5), value: d.appointments }))}
          />
        </Card>
        <Card title={t('revenueTrend')}>
          <BarChart
            data={s.trend14.map((d) => ({ label: d.date.slice(5), value: d.revenue }))}
            formatValue={(v) => money(v)}
          />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title={t('upcoming')} className="lg:col-span-2">
          {s.upcoming.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#64748B]">{t('noUpcoming')}</p>
          ) : (
            <ul className="divide-y divide-[#F1F5F9]">
              {s.upcoming.map((a) => (
                <li
                  key={a.id}
                  className="flex cursor-pointer items-center justify-between gap-4 py-3"
                  onClick={() => router.push(`/appointments/${a.id}`)}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                      style={{ backgroundColor: a.doctor_color ?? '#E2E8F0' }}
                    >
                      <Stethoscope className="h-4 w-4 text-white" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#0F172A]">{a.patient_name}</p>
                      <p className="truncate text-xs text-[#64748B]">
                        {a.doctor_name} · {a.appointment_number}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="text-xs text-[#64748B]">
                      {new Date(a.start_time).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <Badge variant={a.status === 'confirmed' ? 'success' : 'default'}>{statusLabel(a.status)}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={t('topDoctors')}>
          {s.top_doctors.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#64748B]">{t('noData')}</p>
          ) : (
            <ul className="space-y-3">
              {s.top_doctors.map((d, i) => (
                <li key={d.name} className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-[#334155]">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F1F5F9] text-xs font-semibold text-[#64748B]">
                      {i + 1}
                    </span>
                    {d.name}
                  </span>
                  <Badge>{d.appointments}</Badge>
                </li>
              ))}
            </ul>
          )}
          <button
            className="mt-4 flex items-center gap-1 text-sm font-medium text-[#2563EB] hover:underline"
            onClick={() => router.push('/reports')}
          >
            {t('viewReports')}
            <ArrowRight className="h-4 w-4" />
          </button>
        </Card>
      </div>
    </div>
  );
}
