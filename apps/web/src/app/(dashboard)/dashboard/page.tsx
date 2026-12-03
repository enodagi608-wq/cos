'use client';

import { useState, useEffect, useCallback } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { BarChart } from '@/components/ui/BarChart';
import { StatCardSkeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/providers/AuthProvider';
import { useRealtimeTables, useLocalRealtimeEvent } from '@/lib/realtime/useRealtimeChannel';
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

const EMPTY_SUMMARY: DashboardSummary = {
  clinic: { name: 'COS Clinic', timezone: 'UTC' },
  today: {
    appointments: 0,
    completed: 0,
    cancelled: 0,
    no_show: 0,
    waiting: 0,
    new_patients: 0,
    revenue: 0,
  },
  month: { appointments: 0, revenue: 0, new_patients: 0 },
  trend14: [],
  waitlist_count: 0,
  upcoming: [],
  top_doctors: [],
  currency: 'USD',
};

function StatCard({
  label,
  value,
  icon,
  accentClass,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  accentClass: string;
}) {
  return (
    <div
      className={`card-interactive rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 ${accentClass}`}
    >
      <div className="flex items-start justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {label}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-100">
            {value}
          </p>
        </div>
        <div className="shrink-0 rounded-xl p-2.5">{icon}</div>
      </div>
    </div>
  );
}

const STATUS_VARIANTS: Record<string, 'default' | 'success' | 'warning' | 'danger' | 'primary' | 'purple'> = {
  confirmed: 'primary',
  waiting: 'warning',
  in_progress: 'primary',
  completed: 'success',
  cancelled: 'danger',
  no_show: 'danger',
};

export default function DashboardPage() {
  const t = useTranslations('dashboard');
  const tRoot = useTranslations();
  const locale = useLocale();
  const isAr = locale === 'ar';
  const router = useRouter();
  const { profile } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (silent = false) => {
    try {
      if (!silent) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      const res = await fetch('/api/analytics/summary', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as DashboardSummary;
        setSummary(data);
      } else if (!silent) {
        setSummary(EMPTY_SUMMARY);
      }
    } catch {
      if (!silent) {
        setSummary(EMPTY_SUMMARY);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useRealtimeTables({
    channelKey: `dashboard:${profile?.clinic_id ?? 'none'}`,
    enabled: Boolean(profile?.clinic_id),
    debounceMs: 1200,
    tables: [
      {
        table: 'appointments',
        filter: profile?.clinic_id ? `clinic_id=eq.${profile.clinic_id}` : undefined,
      },
      {
        table: 'waitlist',
        filter: profile?.clinic_id ? `clinic_id=eq.${profile.clinic_id}` : undefined,
      },
    ],
    onChange: () => {
      void load(true);
    },
  });

  useLocalRealtimeEvent('appointments', () => {
    void load(true);
  });

  const money = (value: number): string => {
    const currency = summary?.currency ?? 'USD';
    return new Intl.NumberFormat(locale === 'ar' ? 'ar-SA' : 'en', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(value);
  };

  const s = summary ?? EMPTY_SUMMARY;
  const clinicName = profile?.clinic_name || s.clinic.name;

  const [hour, setHour] = useState<number | null>(null);

  useEffect(() => {
    setHour(new Date().getHours());
  }, []);

  const greeting =
    hour === null
      ? isAr
        ? 'مرحباً'
        : 'Welcome'
      : isAr
        ? hour < 12
          ? 'صباح الخير'
          : hour < 17
            ? 'طاب يومك'
            : 'مساء الخير'
        : hour < 12
          ? 'Good morning'
          : hour < 17
            ? 'Good afternoon'
            : 'Good evening';

  return (
    <div className="space-y-7">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            {greeting}
            {profile?.display_name ? `, ${profile.display_name}` : ''}
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            {t('subtitle')} ·{' '}
            <span className="font-semibold text-slate-700 dark:text-slate-200">{clinicName}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void load(true)}
            className="flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-xs transition-all hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{tRoot('reports.refresh')}</span>
          </button>

          <Button size="md" onClick={() => router.push('/appointments/new')} className="gap-2 shadow-xs">
            <Plus className="h-4 w-4" />
            {tRoot('appointment.new')}
          </Button>
        </div>
      </div>

      {/* Quick Launchpad */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {
            label: tRoot('nav.reception'),
            sub: isAr ? 'الطابور المباشر' : 'Live Queue',
            href: '/reception',
            bg: 'bg-[#0E7A8B]/10 dark:bg-[#0E7A8B]/20',
            text: 'text-[#0E7A8B] dark:text-[#3FA7B6]',
            icon: <Users className="h-5 w-5" />,
          },
          {
            label: tRoot('nav.calendar'),
            sub: isAr ? 'جدول الأطباء' : 'Doctor Timelines',
            href: '/calendar',
            bg: 'bg-sky-50 dark:bg-sky-950/40',
            text: 'text-sky-600 dark:text-sky-400',
            icon: <Calendar className="h-5 w-5" />,
          },
          {
            label: tRoot('nav.patients'),
            sub: isAr ? 'السجلات والملفات' : 'Records & History',
            href: '/patients',
            bg: 'bg-emerald-50 dark:bg-emerald-950/40',
            text: 'text-emerald-600 dark:text-emerald-400',
            icon: <UserRound className="h-5 w-5" />,
          },
          {
            label: tRoot('nav.reports'),
            sub: isAr ? 'التحليلات والتصدير' : 'Analytics & Export',
            href: '/reports',
            bg: 'bg-amber-50 dark:bg-amber-950/40',
            text: 'text-amber-600 dark:text-amber-400',
            icon: <BarChart3 className="h-5 w-5" />,
          },
        ].map((item) => (
          <button
            key={item.href}
            type="button"
            onClick={() => router.push(item.href)}
            className="card-interactive flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-start shadow-xs transition-all hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
          >
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.bg} ${item.text}`}>
              {item.icon}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{item.label}</p>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{item.sub}</p>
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
            <Activity className="h-4 w-4 text-slate-400" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {isAr ? 'مؤشرات اليوم' : "Today's Highlights"}
            </h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label={t('todayAppointments')}
              value={String(s.today.appointments)}
              icon={<Calendar className="h-5 w-5 text-[#0E7A8B] dark:text-[#3FA7B6]" />}
              accentClass="border-t-2 border-t-[#0E7A8B]"
            />
            <StatCard
              label={t('waiting')}
              value={String(s.today.waiting)}
              icon={<Users className="h-5 w-5 text-amber-600 dark:text-amber-400" />}
              accentClass="border-t-2 border-t-amber-500"
            />
            <StatCard
              label={t('completedToday')}
              value={String(s.today.completed)}
              icon={<Clock className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />}
              accentClass="border-t-2 border-t-emerald-600"
            />
            <StatCard
              label={t('revenueToday')}
              value={money(s.today.revenue)}
              icon={<CircleDollarSign className="h-5 w-5 text-sky-600 dark:text-sky-400" />}
              accentClass="border-t-2 border-t-sky-600"
            />
          </div>
        </div>
      )}

      {/* Charts */}
      {!loading && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title={t('appointmentsTrend')} description={isAr ? 'آخر ١٤ يوماً' : 'Last 14 days'}>
            <BarChart data={s.trend14.map((d) => ({ label: d.date.slice(5), value: d.appointments }))} />
          </Card>
          <Card title={t('revenueTrend')} description={isAr ? 'آخر ١٤ يوماً' : 'Last 14 days'}>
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
          <Card
            title={t('upcoming')}
            description={isAr ? 'المواعيد التالية' : 'Next appointments'}
            headerAction={
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => router.push('/appointments')}
                className="gap-1 text-xs"
              >
                {tRoot('common.all')}
                <ArrowRight className="h-3 w-3 rtl:rotate-180" />
              </Button>
            }
            className="lg:col-span-2"
          >
            {s.upcoming.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">{t('noUpcoming')}</p>
            ) : (
              <ul className="-mx-2 divide-y divide-slate-100 dark:divide-slate-800">
                {s.upcoming.map((a) => (
                  <li
                    key={a.id}
                    className="flex cursor-pointer items-center justify-between gap-4 rounded-xl px-2 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    onClick={() => router.push(`/appointments/${a.id}`)}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                        style={{ backgroundColor: `${a.doctor_color ?? '#0E7A8B'}18` }}
                      >
                        <Stethoscope className="h-4 w-4" style={{ color: a.doctor_color ?? '#0E7A8B' }} />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {a.patient_name}
                        </p>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {a.doctor_name} · <span className="font-mono text-[11px]">{a.appointment_number}</span>
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {new Date(a.start_time).toLocaleTimeString(locale, {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <Badge variant={STATUS_VARIANTS[a.status] ?? 'default'}>
                        {t(`status.${a.status}`)}
                      </Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title={t('topDoctors')} description={isAr ? 'هذا الشهر' : 'This month'}>
            {s.top_doctors.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">{t('noData')}</p>
            ) : (
              <ul className="space-y-3">
                {s.top_doctors.map((d, i) => (
                  <li key={d.name} className="flex items-center gap-3">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold tabular-nums ${
                        i === 0
                          ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-700 dark:text-slate-200">{d.name}</p>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-[#0E7A8B] transition-all"
                          style={{
                            width: `${(d.appointments / (s.top_doctors[0]?.appointments ?? 1)) * 100}%`,
                          }}
                        />
                      </div>
                    </div>
                    <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                      {d.appointments}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
              <button
                type="button"
                className="flex items-center gap-1.5 text-xs font-semibold text-[#0E7A8B] hover:underline dark:text-[#3FA7B6]"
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
