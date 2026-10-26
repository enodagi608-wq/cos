'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { BarChart } from '@/components/ui/BarChart';
import { StatCardSkeleton } from '@/components/ui/Skeleton';
import {
  Calendar,
  Clock,
  UserRound,
  Users,
  Stethoscope,
  ArrowRight,
  BarChart3,
  CircleDollarSign,
  Plus,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Activity,
} from 'lucide-react';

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

const DEFAULT_SAMPLE_DATA: DashboardSummary = {
  clinic: { name: 'Hope Specialized Clinic', timezone: 'UTC' },
  today: {
    appointments: 14,
    completed: 8,
    cancelled: 1,
    no_show: 0,
    waiting: 3,
    new_patients: 4,
    revenue: 1240,
  },
  month: {
    appointments: 312,
    revenue: 28450,
    new_patients: 84,
  },
  trend14: [
    { date: '2026-10-01', appointments: 18, revenue: 1650 },
    { date: '2026-10-02', appointments: 22, revenue: 2100 },
    { date: '2026-10-03', appointments: 19, revenue: 1800 },
    { date: '2026-10-04', appointments: 25, revenue: 2450 },
    { date: '2026-10-05', appointments: 21, revenue: 1950 },
    { date: '2026-10-06', appointments: 16, revenue: 1400 },
    { date: '2026-10-07', appointments: 24, revenue: 2300 },
    { date: '2026-10-08', appointments: 20, revenue: 1900 },
    { date: '2026-10-09', appointments: 26, revenue: 2600 },
    { date: '2026-10-10', appointments: 23, revenue: 2200 },
    { date: '2026-10-11', appointments: 27, revenue: 2750 },
    { date: '2026-10-12', appointments: 14, revenue: 1240 },
  ],
  waitlist_count: 5,
  upcoming: [
    {
      id: 'app-1',
      appointment_number: 'APP-1042',
      start_time: new Date(Date.now() + 1800000).toISOString(),
      status: 'confirmed',
      patient_name: 'Sarah Al-Mansour',
      doctor_name: 'Dr. Tariq Al-Najjar',
      doctor_color: '#2563EB',
    },
    {
      id: 'app-2',
      appointment_number: 'APP-1043',
      start_time: new Date(Date.now() + 5400000).toISOString(),
      status: 'waiting',
      patient_name: 'Omar Farooq',
      doctor_name: 'Dr. Mona Hassan',
      doctor_color: '#10B981',
    },
    {
      id: 'app-3',
      appointment_number: 'APP-1044',
      start_time: new Date(Date.now() + 9000000).toISOString(),
      status: 'confirmed',
      patient_name: 'Leila Mahmoud',
      doctor_name: 'Dr. Tariq Al-Najjar',
      doctor_color: '#2563EB',
    },
  ],
  top_doctors: [
    { name: 'Dr. Tariq Al-Najjar', appointments: 128 },
    { name: 'Dr. Mona Hassan', appointments: 96 },
    { name: 'Dr. Khaled Kareem', appointments: 88 },
  ],
  currency: 'USD',
};

// Stat card with gradient accent bar
function StatCard({
  label,
  value,
  icon,
  accentClass,
  trend,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  accentClass: string;
  trend?: string;
}) {
  return (
    <div className={`card-interactive rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 ${accentClass}`}>
      <div className="flex items-start justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{value}</p>
          {trend && (
            <div className="mt-1.5 flex items-center gap-1">
              <TrendingUp className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">{trend}</span>
            </div>
          )}
        </div>
        <div className="shrink-0 rounded-xl p-2.5">{icon}</div>
      </div>
    </div>
  );
}

const STATUS_VARIANTS: Record<string, 'default' | 'success' | 'warning' | 'danger' | 'primary' | 'purple'> = {
  confirmed: 'primary',
  waiting: 'warning',
  in_progress: 'info' as 'primary',
  completed: 'success',
  cancelled: 'danger',
  no_show: 'danger',
};

export default function DashboardPage() {
  const t = useTranslations('dashboard');
  const router = useRouter();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSampleMode, setIsSampleMode] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/analytics/summary', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as DashboardSummary;
        setSummary(data);
        setIsSampleMode(false);
      } else {
        setSummary(DEFAULT_SAMPLE_DATA);
        setIsSampleMode(true);
      }
    } catch {
      setSummary(DEFAULT_SAMPLE_DATA);
      setIsSampleMode(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const money = (value: number): string => {
    const currency = summary?.currency ?? 'USD';
    return new Intl.NumberFormat('en', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value);
  };

  const s = summary ?? DEFAULT_SAMPLE_DATA;

  const today = new Date();
  const greeting = today.getHours() < 12 ? 'Good morning' : today.getHours() < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="space-y-7">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              {greeting} 👋
            </h1>
            {isSampleMode && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[11px] font-semibold text-blue-600 dark:border-blue-900/40 dark:bg-blue-950/40 dark:text-blue-400">
                <Sparkles className="h-3 w-3" />
                Demo Data
              </span>
            )}
          </div>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            {t('subtitle')} ·{' '}
            <span className="font-semibold text-slate-700 dark:text-slate-200">{s.clinic.name}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => void load()}
            className="flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-xs transition-all hover:border-slate-300 hover:shadow-sm active:scale-[0.98] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <Button
            size="md"
            onClick={() => router.push('/appointments/new')}
            className="gap-2 shadow-sm shadow-blue-500/20"
          >
            <Plus className="h-4 w-4" />
            New Appointment
          </Button>
        </div>
      </div>

      {/* Quick Launchpad */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {
            label: 'Reception',
            sub: 'Live Queue',
            href: '/reception',
            bg: 'bg-blue-50 dark:bg-blue-950/40',
            text: 'text-blue-600 dark:text-blue-400',
            icon: <Users className="h-5 w-5" />,
          },
          {
            label: 'Calendar',
            sub: 'Doctor Timelines',
            href: '/calendar',
            bg: 'bg-violet-50 dark:bg-violet-950/40',
            text: 'text-violet-600 dark:text-violet-400',
            icon: <Calendar className="h-5 w-5" />,
          },
          {
            label: 'Patients',
            sub: 'Records & History',
            href: '/patients',
            bg: 'bg-emerald-50 dark:bg-emerald-950/40',
            text: 'text-emerald-600 dark:text-emerald-400',
            icon: <UserRound className="h-5 w-5" />,
          },
          {
            label: 'Reports',
            sub: 'Analytics & Insights',
            href: '/reports',
            bg: 'bg-amber-50 dark:bg-amber-950/40',
            text: 'text-amber-600 dark:text-amber-400',
            icon: <BarChart3 className="h-5 w-5" />,
          },
        ].map((item) => (
          <button
            key={item.href}
            onClick={() => router.push(item.href)}
            className="card-interactive flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-start shadow-xs transition-all hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
          >
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.bg} ${item.text}`}>
              {item.icon}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{item.label}</p>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">{item.sub}</p>
            </div>
          </button>
        ))}
      </div>

      {/* Today's Stats */}
      {loading && !summary ? (
        <div>
          <div className="mb-3 h-4 w-32 rounded skeleton-shimmer" />
          <StatCardSkeleton count={4} />
        </div>
      ) : (
        <div>
          <div className="mb-3 flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#94A3B8]" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">Today&apos;s Highlights</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label={t('todayAppointments')}
              value={String(s.today.appointments)}
              icon={<Calendar className="h-5 w-5 text-[#2563EB]" />}
              accentClass="border-t-2 border-t-[#2563EB]"
            />
            <StatCard
              label={t('waiting')}
              value={String(s.today.waiting)}
              icon={<Users className="h-5 w-5 text-[#D97706]" />}
              accentClass="border-t-2 border-t-[#D97706]"
            />
            <StatCard
              label={t('completedToday')}
              value={String(s.today.completed)}
              icon={<Clock className="h-5 w-5 text-[#16A34A]" />}
              accentClass="border-t-2 border-t-[#16A34A]"
            />
            <StatCard
              label={t('revenueToday')}
              value={money(s.today.revenue)}
              icon={<CircleDollarSign className="h-5 w-5 text-[#7C3AED]" />}
              accentClass="border-t-2 border-t-[#7C3AED]"
            />
          </div>
        </div>
      )}

      {/* Monthly Stats */}
      {!loading && (
        <div>
          <div className="mb-3 flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#94A3B8]" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">Monthly Performance</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label={t('monthlyAppointments')}
              value={String(s.month.appointments)}
              icon={<BarChart3 className="h-5 w-5 text-[#2563EB]" />}
              accentClass="border-t-2 border-t-[#2563EB]"
              trend="+12% vs last month"
            />
            <StatCard
              label={t('monthlyRevenue')}
              value={money(s.month.revenue)}
              icon={<CircleDollarSign className="h-5 w-5 text-[#7C3AED]" />}
              accentClass="border-t-2 border-t-[#7C3AED]"
              trend="+8% vs last month"
            />
            <StatCard
              label={t('newPatientsMonth')}
              value={String(s.month.new_patients)}
              icon={<UserRound className="h-5 w-5 text-[#16A34A]" />}
              accentClass="border-t-2 border-t-[#16A34A]"
            />
            <StatCard
              label={t('waitlistCount')}
              value={String(s.waitlist_count)}
              icon={<Users className="h-5 w-5 text-[#D97706]" />}
              accentClass="border-t-2 border-t-[#D97706]"
            />
          </div>
        </div>
      )}

      {/* Charts */}
      {!loading && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card
            title={t('appointmentsTrend')}
            description="14-day appointments trend"
            className="card-interactive"
          >
            <BarChart
              data={s.trend14.map((d) => ({ label: d.date.slice(5), value: d.appointments }))}
            />
          </Card>
          <Card
            title={t('revenueTrend')}
            description="14-day revenue trend"
            className="card-interactive"
          >
            <BarChart
              data={s.trend14.map((d) => ({ label: d.date.slice(5), value: d.revenue }))}
              formatValue={(v) => money(v)}
            />
          </Card>
        </div>
      )}

      {/* Upcoming & Top Doctors */}
      {!loading && (
        <div className="grid gap-4 lg:grid-cols-3">
          {/* Upcoming appointments */}
          <Card
            title={t('upcoming')}
            description="Next appointments"
            headerAction={
              <Button
                variant="ghost"
                size="sm"
                onClick={() => router.push('/appointments')}
                className="gap-1 text-xs"
              >
                View all
                <ArrowRight className="h-3 w-3" />
              </Button>
            }
            className="lg:col-span-2"
          >
            {s.upcoming.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">{t('noUpcoming')}</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 -mx-2">
                {s.upcoming.map((a) => (
                  <li
                    key={a.id}
                    className="flex cursor-pointer items-center justify-between gap-4 rounded-xl px-2 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-850"
                    onClick={() => router.push(`/appointments/${a.id}`)}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-xs"
                        style={{ backgroundColor: `${a.doctor_color ?? '#2563EB'}18` }}
                      >
                        <Stethoscope
                          className="h-4 w-4"
                          style={{ color: a.doctor_color ?? '#2563EB' }}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{a.patient_name}</p>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {a.doctor_name} · <span className="font-mono text-[11px]">{a.appointment_number}</span>
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-xs text-slate-400 dark:text-slate-500">
                        {new Date(a.start_time).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <Badge variant={STATUS_VARIANTS[a.status] ?? 'default'} dot>
                        {a.status}
                      </Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Top Doctors */}
          <Card
            title={t('topDoctors')}
            description="This month"
          >
            {s.top_doctors.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">{t('noData')}</p>
            ) : (
              <ul className="space-y-3">
                {s.top_doctors.map((d, i) => (
                  <li key={d.name} className="flex items-center gap-3">
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                      i === 0
                        ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400'
                        : i === 1
                        ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        : 'bg-orange-50 text-orange-600 dark:bg-orange-950/50 dark:text-orange-400'
                    }`}>
                      {i + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="truncate text-sm font-medium text-slate-700 dark:text-slate-200">{d.name}</p>
                      <div className="mt-1 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 transition-all"
                          style={{
                            width: `${(d.appointments / (s.top_doctors[0]?.appointments ?? 1)) * 100}%`,
                          }}
                        />
                      </div>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-slate-500 dark:text-slate-400">{d.appointments}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-5 border-t border-slate-100 dark:border-slate-800 pt-4">
              <button
                className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400 transition-colors"
                onClick={() => router.push('/reports')}
              >
                {t('viewReports')}
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
              </button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
