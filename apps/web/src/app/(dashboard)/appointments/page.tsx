'use client';

import { useState, useEffect, useCallback } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { usePermissions } from '@/lib/permissions/usePermissions';
import { useRealtimeTable, useLocalRealtimeEvent } from '@/lib/realtime/useRealtimeChannel';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Toast } from '@/components/ui/Toast';
import { AppointmentListSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { PatientAvatar } from '@/components/ui/PatientAvatar';
import {
  Calendar,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  Clock,
  Stethoscope,
  SlidersHorizontal,
  X,
} from 'lucide-react';

interface Doctor {
  id: string;
  name: string;
  color: string;
}

interface Patient {
  id: string;
  name: string;
  phone: string | null;
  gender: string | null;
}

interface Service {
  id: string;
  name: string;
  name_ar: string | null;
  duration_minutes: number;
}

interface Appointment {
  id: string;
  appointment_number: string;
  start_time: string;
  end_time: string;
  status: string;
  notes: string | null;
  source: string;
  doctors: Doctor;
  patients: Patient;
  services: Service;
}

interface ListResponse {
  data: Appointment[];
  total: number;
  page: number;
  page_size: number;
}

interface DoctorOption {
  id: string;
  name: string;
}

const STATUS_VARIANTS: Record<string, 'default' | 'success' | 'warning' | 'danger' | 'primary' | 'purple'> = {
  draft: 'default',
  pending: 'warning',
  confirmed: 'primary',
  checked_in: 'default',
  waiting: 'warning',
  in_progress: 'primary',
  completed: 'success',
  cancelled: 'danger',
  no_show: 'danger',
  rescheduled: 'purple',
};

const TIME_TABS = ['all', 'today', 'upcoming', 'past'] as const;

const STATUS_OPTIONS = [
  'draft',
  'pending',
  'confirmed',
  'checked_in',
  'waiting',
  'in_progress',
  'completed',
  'cancelled',
  'no_show',
  'rescheduled',
];

export default function AppointmentsPage() {
  const t = useTranslations();
  const locale = useLocale();
  const isAr = locale === 'ar';
  const router = useRouter();
  const { profile } = useAuth();
  const { can } = usePermissions();

  const [loading, setLoading] = useState(true);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [doctorFilter, setDoctorFilter] = useState('');
  const [doctors, setDoctors] = useState<DoctorOption[]>([]);
  const [timeTab, setTimeTab] = useState<string>('today');
  const [showFilters, setShowFilters] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const canCreate = can.manage('appointment') || can.create('patient');

  useEffect(() => {
    if (!profile?.clinic_id) return;
    fetch('/api/doctors?page_size=500')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.data)) {
          setDoctors(d.data.map((doc: { id: string; name: string }) => ({ id: doc.id, name: doc.name })));
        }
      })
      .catch(() => {});
  }, [profile?.clinic_id]);

  const getDateParams = useCallback(() => {
    const now = new Date();
    const today = now.toISOString().split('T')[0];
    switch (timeTab) {
      case 'today':
        return { date_from: today, date_to: `${today}T23:59:59Z` };
      case 'upcoming':
        return { date_from: today };
      case 'past':
        return { date_to: now.toISOString() };
      default:
        return {};
    }
  }, [timeTab]);

  const loadAppointments = useCallback(
    async (silent = false) => {
      if (!profile?.clinic_id) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set('page', page.toString());
        params.set('page_size', pageSize.toString());
        if (statusFilter) params.set('status', statusFilter);
        if (doctorFilter) params.set('doctor_id', doctorFilter);
        if (search) params.set('q', search);

        const dateParams = getDateParams();
        if (dateParams.date_from) params.set('date_from', dateParams.date_from);
        if (dateParams.date_to) params.set('date_to', dateParams.date_to);

        const res = await fetch(`/api/appointments?${params}`, { cache: 'no-store' });
        const data = (await res.json()) as ListResponse;
        if (!res.ok) throw new Error('Failed to load appointments');
        setAppointments(data.data ?? []);
        setTotal(data.total ?? 0);
      } catch {
        if (!silent) {
          setToast({ open: true, title: t('common.error'), variant: 'error' });
        }
      } finally {
        setLoading(false);
      }
    },
    [profile?.clinic_id, page, pageSize, search, statusFilter, doctorFilter, getDateParams, t],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAppointments(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadAppointments]);

  useRealtimeTable<Record<string, unknown>>({
    table: 'appointments',
    filter: profile?.clinic_id ? `clinic_id=eq.${profile.clinic_id}` : undefined,
    enabled: Boolean(profile?.clinic_id),
    debounceMs: 600,
    onChange: (payload) => {
      if (payload.eventType === 'DELETE' && payload.old?.id) {
        const deletedId = String(payload.old.id);
        setAppointments((prev) => prev.filter((a) => a.id !== deletedId));
        return;
      }
      if (payload.eventType === 'UPDATE' && payload.new?.id && !statusFilter) {
        const updatedId = String(payload.new.id);
        setAppointments((prev) =>
          prev.map((a) =>
            a.id === updatedId
              ? {
                  ...a,
                  status: typeof payload.new?.status === 'string' ? payload.new.status : a.status,
                  start_time: typeof payload.new?.start_time === 'string' ? payload.new.start_time : a.start_time,
                  end_time: typeof payload.new?.end_time === 'string' ? payload.new.end_time : a.end_time,
                }
              : a,
          ),
        );
        return;
      }
      void loadAppointments(true);
    },
  });

  useLocalRealtimeEvent('appointments', () => {
    void loadAppointments(true);
  });

  const totalPages = Math.ceil(total / pageSize);
  const hasFilters = !!(search || statusFilter || doctorFilter || timeTab !== 'all');

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('');
    setDoctorFilter('');
    setTimeTab('all');
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('nav.appointments')}</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            {loading ? '...' : `${total.toLocaleString()} ${t('common.total')}`}
            {timeTab !== 'all' && (
              <span className="ms-1.5 font-medium text-[#0E7A8B] dark:text-[#3FA7B6]">
                · {t(`appointment.filters.${timeTab}`)}
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={`flex h-9 items-center gap-2 rounded-xl border px-3.5 text-sm font-medium transition-all ${
              showFilters || hasFilters
                ? 'border-[#0E7A8B] bg-[#0E7A8B]/10 text-[#0E7A8B] dark:text-[#3FA7B6]'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            {t('common.filter')}
            {hasFilters && (
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#0E7A8B] text-[10px] font-bold text-white">
                {[search, statusFilter, doctorFilter, timeTab !== 'all'].filter(Boolean).length}
              </span>
            )}
          </button>
          {canCreate && (
            <Button onClick={() => router.push('/appointments/new')} size="md" className="gap-2 shadow-xs">
              <Plus className="h-4 w-4" />
              {t('appointment.new')}
            </Button>
          )}
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
        <input
          type="text"
          placeholder={
            isAr
              ? 'ابحث باسم المريض أو الطبيب أو رقم الموعد...'
              : 'Search by patient name, doctor, or appointment number...'
          }
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              setPage(1);
              void loadAppointments();
            }
          }}
          className="h-10 w-full rounded-xl border border-slate-200 bg-white ps-10 pe-10 text-sm text-slate-900 placeholder:text-slate-400 transition-all hover:border-slate-300 focus:border-[#0E7A8B] focus:outline-none focus:ring-2 focus:ring-[#0E7A8B]/20 dark:border-slate-800 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label="Clear search"
            className="absolute end-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Filters Panel */}
      {showFilters && (
        <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs animate-fade-in dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="mb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">{t('appointment.date')}</p>
            <div className="segment-control">
              {TIME_TABS.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setTimeTab(tab);
                    setPage(1);
                  }}
                  className={`segment-control-item ${timeTab === tab ? 'active' : ''}`}
                >
                  {t(`appointment.filters.${tab}`)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">{t('reports.status')}</p>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="form-input h-9 w-44 text-sm"
            >
              <option value="">{t('reports.allStatuses')}</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {t(`appointment.status.${s}`)}
                </option>
              ))}
            </select>
          </div>

          {doctors.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">{t('appointment.doctor')}</p>
              <select
                value={doctorFilter}
                onChange={(e) => {
                  setDoctorFilter(e.target.value);
                  setPage(1);
                }}
                className="form-input h-9 w-44 text-sm"
              >
                <option value="">{t('reports.allDoctors')}</option>
                {doctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {hasFilters && (
            <div className="flex items-end">
              <button
                type="button"
                onClick={clearFilters}
                className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-600 transition-colors hover:border-slate-300 hover:text-red-600 dark:border-slate-800 dark:text-slate-300"
              >
                <X className="h-3.5 w-3.5" />
                {t('common.all')}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Appointments List */}
      {loading ? (
        <AppointmentListSkeleton count={6} />
      ) : appointments.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <EmptyState
            icon={<Calendar className="h-10 w-10" />}
            title={t('common.noData')}
            description={
              hasFilters
                ? isAr
                  ? 'جرّب تعديل كلمات البحث أو الفلاتر.'
                  : 'Try adjusting your search or filters.'
                : isAr
                  ? 'احجز أول موعد للبدء.'
                  : 'Schedule your first appointment to get started.'
            }
            action={
              canCreate && !hasFilters
                ? {
                    label: t('appointment.new'),
                    onClick: () => router.push('/appointments/new'),
                    icon: <Plus className="h-4 w-4" />,
                  }
                : undefined
            }
            secondaryAction={
              hasFilters
                ? { label: t('common.all'), onClick: clearFilters, variant: 'secondary' }
                : undefined
            }
          />
        </div>
      ) : (
        <>
          <div className="space-y-2.5">
            {appointments.map((appt) => {
              const start = new Date(appt.start_time);
              const end = new Date(appt.end_time);
              const durationMins = Math.round((end.getTime() - start.getTime()) / 60000);
              return (
                <div
                  key={appt.id}
                  onClick={() => router.push(`/appointments/${appt.id}`)}
                  className="card-interactive flex cursor-pointer flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-start gap-4">
                    <div className="flex min-w-[72px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-center dark:border-slate-800 dark:bg-slate-800/70">
                      <span className="text-[11px] font-medium text-slate-400">
                        {start.toLocaleDateString(locale, { month: 'short', day: 'numeric' })}
                      </span>
                      <span className="mt-0.5 text-lg font-bold leading-none tabular-nums text-slate-900 dark:text-white">
                        {start.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false })}
                      </span>
                      <span className="mt-0.5 text-[10px] tabular-nums text-slate-400">{durationMins}m</span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] text-slate-400">{appt.appointment_number}</span>
                        <Badge variant={STATUS_VARIANTS[appt.status] ?? 'default'}>
                          {t(`appointment.status.${appt.status}`)}
                        </Badge>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                        <span className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                          <PatientAvatar name={appt.patients.name} seed={appt.patients.id} size="xs" shape="circle" />
                          {appt.patients.name}
                        </span>
                        <span className="flex items-center gap-1.5 text-sm">
                          <Stethoscope
                            className="h-3.5 w-3.5 shrink-0"
                            style={{ color: appt.doctors.color || '#0E7A8B' }}
                          />
                          <span className="text-slate-600 dark:text-slate-300">{appt.doctors.name}</span>
                        </span>
                        <span className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400">
                          <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          {isAr && appt.services.name_ar ? appt.services.name_ar : appt.services.name}
                        </span>
                      </div>
                    </div>
                  </div>

                  <ChevronRight className="hidden h-4 w-4 shrink-0 text-slate-300 sm:block rtl:rotate-180 dark:text-slate-600" />
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-5 py-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <span className="text-sm tabular-nums text-slate-500 dark:text-slate-400">
                {t('common.page')} {page} / {totalPages} · {total} {t('common.total')}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
                  {t('common.back')}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  {t('common.next')}
                  <ChevronRight className="h-4 w-4 rtl:rotate-180" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <Toast
        open={toast.open}
        onOpenChange={(open) => setToast((prev) => ({ ...prev, open }))}
        title={toast.title}
        variant={toast.variant}
      />
    </div>
  );
}
