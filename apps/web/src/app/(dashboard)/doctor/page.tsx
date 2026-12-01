'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import {
  useRealtimeTable,
  emitLocalRealtimeEvent,
  useLocalRealtimeEvent,
  type RealtimeChangePayload,
} from '@/lib/realtime/useRealtimeChannel';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Toast } from '@/components/ui/Toast';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { PatientAvatar } from '@/components/ui/PatientAvatar';
import { Activity, Clock, RefreshCw, Stethoscope, UserRound, ArrowRight, CheckCircle2, Play } from 'lucide-react';

interface Appointment {
  id: string;
  appointment_number: string;
  start_time: string;
  end_time: string;
  status: string;
  notes: string | null;
  doctors: { id: string; name: string; color: string | null };
  patients: { id: string; name: string; phone: string | null };
  services: { id: string; name: string; name_ar: string | null; duration_minutes: number };
}

interface DoctorOption {
  id: string;
  name: string;
}

const STATUS_VARIANTS: Record<string, 'default' | 'success' | 'warning' | 'danger' | 'primary'> = {
  pending: 'warning',
  confirmed: 'primary',
  checked_in: 'default',
  waiting: 'warning',
  in_progress: 'primary',
  completed: 'success',
};

export default function DoctorWorkspacePage() {
  const t = useTranslations();
  const locale = useLocale();
  const isAr = locale === 'ar';
  const router = useRouter();
  const { profile } = useAuth();

  const [loading, setLoading] = useState(true);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [doctors, setDoctors] = useState<DoctorOption[]>([]);
  const [doctorFilter, setDoctorFilter] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({
    open: false,
    title: '',
  });
  const appointmentsRef = useRef<Appointment[]>([]);
  useEffect(() => {
    appointmentsRef.current = appointments;
  }, [appointments]);

  useEffect(() => {
    if (!profile?.clinic_id) return;
    fetch('/api/doctors?page_size=200', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { data?: DoctorOption[] } | null) => {
        if (d && Array.isArray(d.data)) setDoctors(d.data);
      })
      .catch(() => {});
  }, [profile?.clinic_id]);

  const loadQueue = useCallback(
    async (silent = false) => {
      if (!profile?.clinic_id) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      try {
        const now = new Date();
        const dateFrom = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
        const dateTo = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).toISOString();
        const params = new URLSearchParams({ date_from: dateFrom, date_to: dateTo, page_size: '200' });
        if (doctorFilter) params.set('doctor_id', doctorFilter);

        const apptRes = await fetch(`/api/appointments?${params}`, { cache: 'no-store' });
        const apptJson = (await apptRes.json()) as { data?: Appointment[] };
        setAppointments(Array.isArray(apptJson.data) ? apptJson.data : []);
      } catch {
        if (!silent) {
          setToast({ open: true, title: t('common.error'), variant: 'error' });
        }
      } finally {
        setLoading(false);
      }
    },
    [profile?.clinic_id, doctorFilter, t],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadQueue(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadQueue]);

  const isRelevantChange = useCallback(
    (payload: RealtimeChangePayload<Record<string, unknown>>) => {
      const id = String(payload.new?.id ?? payload.old?.id ?? '');
      if (id && appointmentsRef.current.some((a) => a.id === id)) return true;
      if (doctorFilter && payload.new?.doctor_id && String(payload.new.doctor_id) !== doctorFilter) {
        return false;
      }
      const startTime = String(payload.new?.start_time ?? payload.old?.start_time ?? '');
      if (!startTime) return true;
      const now = new Date();
      const startMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      const endMs = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();
      const ts = new Date(startTime).getTime();
      return Number.isFinite(ts) && ts >= startMs && ts <= endMs;
    },
    [doctorFilter],
  );

  useRealtimeTable<Record<string, unknown>>({
    table: 'appointments',
    filter: profile?.clinic_id ? `clinic_id=eq.${profile.clinic_id}` : undefined,
    enabled: Boolean(profile?.clinic_id),
    debounceMs: 450,
    shouldHandle: isRelevantChange,
    onChange: (payload) => {
      if (payload.eventType === 'UPDATE' && payload.new?.id) {
        const updatedId = String(payload.new.id);
        const existing = appointmentsRef.current.find((a) => a.id === updatedId);
        if (existing) {
          setAppointments((prev) =>
            prev.map((a) =>
              a.id === updatedId
                ? {
                    ...a,
                    status: typeof payload.new?.status === 'string' ? payload.new.status : a.status,
                    notes: payload.new?.notes !== undefined ? (payload.new.notes as string | null) : a.notes,
                  }
                : a,
            ),
          );
          return;
        }
      }
      void loadQueue(true);
    },
  });

  useLocalRealtimeEvent('appointments', () => void loadQueue(true));

  const transitionStatus = async (id: string, status: 'in_progress' | 'completed') => {
    setUpdatingId(id);
    try {
      const res = await fetch(`/api/appointments/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        setToast({ open: true, title: t('common.error'), variant: 'error' });
        return;
      }
      setAppointments((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
      emitLocalRealtimeEvent('appointments', { id, status });
      setToast({ open: true, title: t(`appointment.status.${status}`), variant: 'success' });
    } finally {
      setUpdatingId(null);
    }
  };

  const activeVisits = appointments.filter((a) => a.status === 'in_progress');
  const readyQueue = appointments.filter((a) => a.status === 'checked_in' || a.status === 'waiting');
  const upcoming = appointments.filter((a) => a.status === 'confirmed' || a.status === 'pending');
  const completed = appointments.filter((a) => a.status === 'completed');

  const renderQueueCard = (appt: Appointment) => {
    const start = new Date(appt.start_time);
    return (
      <div
        key={appt.id}
        className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="flex min-w-[64px] flex-col items-center justify-center rounded-xl bg-slate-100 px-2.5 py-2 dark:bg-slate-800">
            <span className="text-base font-bold tabular-nums text-slate-900 dark:text-white">
              {start.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false })}
            </span>
            <span className="text-[10px] tabular-nums text-slate-400">{appt.services.duration_minutes}m</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => router.push(`/patients/${appt.patients.id}`)}
                className="flex items-center gap-2 text-start font-semibold text-slate-900 transition-colors hover:text-[#0E7A8B] dark:text-white dark:hover:text-[#3FA7B6]"
              >
                <PatientAvatar name={appt.patients.name} seed={appt.patients.id} size="xs" shape="circle" />
                <span>{appt.patients.name}</span>
              </button>
              <Badge variant={STATUS_VARIANTS[appt.status] ?? 'default'} size="sm">
                {t(`appointment.status.${appt.status}`)}
              </Badge>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1">
                <Stethoscope className="h-3 w-3" />
                {appt.doctors.name}
              </span>
              <span className="flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {isAr && appt.services.name_ar ? appt.services.name_ar : appt.services.name}
              </span>
            </div>
            {appt.notes && (
              <p className="mt-1.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">{appt.notes}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {(appt.status === 'waiting' || appt.status === 'checked_in') && (
            <Button
              type="button"
              size="sm"
              loading={updatingId === appt.id}
              onClick={() => void transitionStatus(appt.id, 'in_progress')}
            >
              <Play className="me-1.5 h-3.5 w-3.5" />
              {t('doctorWorkspace.startVisit')}
            </Button>
          )}
          {appt.status === 'in_progress' && (
            <Button
              type="button"
              size="sm"
              variant="success"
              loading={updatingId === appt.id}
              onClick={() => void transitionStatus(appt.id, 'completed')}
            >
              <CheckCircle2 className="me-1.5 h-3.5 w-3.5" />
              {t('doctorWorkspace.completeVisit')}
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => router.push(`/patients/${appt.patients.id}`)}
          >
            <UserRound className="me-1.5 h-3.5 w-3.5" />
            {t('doctorWorkspace.openPatient')}
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={() => router.push(`/appointments/${appt.id}`)}
            aria-label={t('doctorWorkspace.openAppointment')}
          >
            <ArrowRight className="h-4 w-4 rtl:rotate-180" />
          </Button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('doctorWorkspace.title')}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('doctorWorkspace.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {doctors.length > 0 && (
            <select
              value={doctorFilter}
              onChange={(e) => setDoctorFilter(e.target.value)}
              className="form-input h-9 w-48 text-sm"
            >
              <option value="">{t('doctorWorkspace.allDoctors')}</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          )}
          <Button type="button" variant="secondary" size="sm" onClick={() => void loadQueue()}>
            <RefreshCw className="me-1.5 h-4 w-4" />
            {t('reports.refresh')}
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('doctorWorkspace.inConsultation')}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#0E7A8B] dark:text-[#3FA7B6]">
            {activeVisits.length}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('doctorWorkspace.readyForDoctor')}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {readyQueue.length}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('doctorWorkspace.upcomingToday')}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{upcoming.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('doctorWorkspace.completedToday')}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {completed.length}
          </p>
        </Card>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : appointments.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Activity className="h-10 w-10 text-slate-400" />}
            title={t('doctorWorkspace.emptyQueue')}
            description={t('doctorWorkspace.emptyQueueDesc')}
          />
        </Card>
      ) : (
        <div className="space-y-6">
          {activeVisits.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-[#0E7A8B] dark:text-[#3FA7B6]">
                {t('doctorWorkspace.inConsultation')} ({activeVisits.length})
              </h2>
              <div className="space-y-2.5">{activeVisits.map(renderQueueCard)}</div>
            </section>
          )}

          {readyQueue.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                {t('doctorWorkspace.readyForDoctor')} ({readyQueue.length})
              </h2>
              <div className="space-y-2.5">{readyQueue.map(renderQueueCard)}</div>
            </section>
          )}

          {upcoming.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t('doctorWorkspace.upcomingToday')} ({upcoming.length})
              </h2>
              <div className="space-y-2.5">{upcoming.map(renderQueueCard)}</div>
            </section>
          )}

          {completed.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                {t('doctorWorkspace.completedToday')} ({completed.length})
              </h2>
              <div className="space-y-2.5">{completed.map(renderQueueCard)}</div>
            </section>
          )}
        </div>
      )}

      <Toast
        open={toast.open}
        title={toast.title}
        variant={toast.variant}
        onOpenChange={() => setToast({ open: false, title: '' })}
      />
    </div>
  );
}
