'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { usePermissions } from '@/lib/permissions/usePermissions';
import {
  useRealtimeTables,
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
import { QrScannerModal, type CheckedInAppointment } from '@/components/reception/QrScannerModal';
import { NearbyClinicsMapPanel } from '@/components/reception/NearbyClinicsMapPanel';
import { isValidTransition, type AppointmentStatus } from '@/lib/validators/appointment';
import {
  Calendar,
  Clock,
  User,
  UserRound,
  Stethoscope,
  Plus,
  Search,
  ArrowRight,
  RefreshCw,
  Clock3,
  X,
  Sparkles,
  AlertTriangle,
  Check,
  QrCode,
  Map as MapIcon,
  ListTodo,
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
  doctors: Doctor;
  patients: Patient;
  services: Service;
}

interface TriageResult {
  urgency: 'routine' | 'priority' | 'urgent';
  suggested_duration_minutes: number;
  suggested_buffer_minutes: number;
  red_flags: string[];
  rationale: string;
  rationale_ar: string;
  advisory_note: string;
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

const URGENCY_VARIANTS: Record<TriageResult['urgency'], 'success' | 'warning' | 'danger'> = {
  routine: 'success',
  priority: 'warning',
  urgent: 'danger',
};

const SUMMARY_STATUSES = ['pending', 'confirmed', 'checked_in', 'waiting', 'in_progress'] as const;

export default function ReceptionDashboardPage() {
  const t = useTranslations();
  const locale = useLocale();
  const isAr = locale === 'ar';
  const router = useRouter();
  const { profile } = useAuth();
  const { can } = usePermissions();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [waitlistCount, setWaitlistCount] = useState(0);
  const [patientSearch, setPatientSearch] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [activeView, setActiveView] = useState<'queue' | 'map'>('queue');
  const [toast, setToast] = useState<{ open: boolean; title: string; description?: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  // AI Triage state (assistive only — requires human confirmation before updating DB)
  const [aiTriageEnabled, setAiTriageEnabled] = useState(false);
  const [todayDateLabel, setTodayDateLabel] = useState('');

  useEffect(() => {
    setTodayDateLabel(
      new Date().toLocaleDateString(locale, {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }),
    );
  }, [locale]);
  const [triageServiceId, setTriageServiceId] = useState('');
  const [triageSymptoms, setTriageSymptoms] = useState('');
  const [triageLoading, setTriageLoading] = useState(false);
  const [triageResult, setTriageResult] = useState<TriageResult | null>(null);
  const [appointmentTriages, setAppointmentTriages] = useState<Record<string, TriageResult>>({});
  const [triagingAppointmentId, setTriagingAppointmentId] = useState<string | null>(null);
  const [applyingDurationId, setApplyingDurationId] = useState<string | null>(null);

  useEffect(() => {
    try {
      if (window.localStorage.getItem('cos:reception:ai-triage') === '1') {
        setAiTriageEnabled(true);
      }
    } catch {
      // Ignore storage access restrictions
    }
  }, []);

  const handleToggleAiTriage = () => {
    setAiTriageEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('cos:reception:ai-triage', next ? '1' : '0');
      } catch {
        // Ignore storage access restrictions
      }
      return next;
    });
  };

  const appointmentsRef = useRef<Appointment[]>([]);
  useEffect(() => {
    appointmentsRef.current = appointments;
  }, [appointments]);

  const canCreate = can.manage('appointment') || can.create('patient');
  const canManage = can.manage('appointment');

  const getTodayBounds = useCallback(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    return {
      date_from: start.toISOString(),
      date_to: end.toISOString(),
      startMs: start.getTime(),
      endMs: end.getTime(),
    };
  }, []);

  const loadServices = useCallback(async () => {
    if (!profile?.clinic_id) return;
    try {
      const svcRes = await fetch('/api/services?page_size=100&is_active=true', { cache: 'no-store' });
      if (!svcRes.ok) return;
      const s = (await svcRes.json()) as { data?: Service[] };
      const loadedServices = Array.isArray(s.data) ? s.data : [];
      setServices(loadedServices);
      const firstService = loadedServices[0];
      if (firstService) {
        setTriageServiceId((prev) => prev || firstService.id);
      }
    } catch {
      // Non-critical service metadata load
    }
  }, [profile?.clinic_id]);

  const loadWaitlistCount = useCallback(async () => {
    if (!profile?.clinic_id) return;
    try {
      const waitRes = await fetch('/api/waitlist?status=waiting&page_size=1', { cache: 'no-store' });
      if (!waitRes.ok) return;
      const w = (await waitRes.json()) as { total?: number };
      setWaitlistCount(w.total ?? 0);
    } catch {
      // Ignore background waitlist count failure
    }
  }, [profile?.clinic_id]);

  const loadTodayAppointments = useCallback(
    async (silent = false) => {
      if (!profile?.clinic_id) {
        setLoading(false);
        return;
      }
      if (!silent) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      try {
        const { date_from, date_to } = getTodayBounds();
        const params = new URLSearchParams({ date_from, date_to, page_size: '200' });
        const apptRes = await fetch(`/api/appointments?${params}`, { cache: 'no-store' });
        const data = (await apptRes.json()) as { data?: Appointment[] };
        if (!apptRes.ok) throw new Error('Failed to load');
        setAppointments(Array.isArray(data.data) ? data.data : []);
      } catch {
        if (!silent) {
          setToast({ open: true, title: t('common.error'), variant: 'error' });
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [profile?.clinic_id, getTodayBounds, t],
  );

  const loadAllInitial = useCallback(async () => {
    if (!profile?.clinic_id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    await Promise.all([
      loadTodayAppointments(true),
      loadWaitlistCount(),
      loadServices(),
    ]);
    setLoading(false);
  }, [profile?.clinic_id, loadTodayAppointments, loadWaitlistCount, loadServices]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAllInitial();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadAllInitial]);

  const isRelevantAppointmentChange = useCallback(
    (payload: RealtimeChangePayload<Record<string, unknown>>) => {
      const newRow = payload.new;
      const oldRow = payload.old;
      const id = String(newRow?.id ?? oldRow?.id ?? '');
      if (id && appointmentsRef.current.some((a) => a.id === id)) {
        return true;
      }
      const { startMs, endMs } = getTodayBounds();
      const candidateTime = String(newRow?.start_time ?? oldRow?.start_time ?? '');
      if (!candidateTime) return payload.eventType === 'INSERT' || payload.eventType === 'DELETE';
      const ts = new Date(candidateTime).getTime();
      return Number.isFinite(ts) && ts >= startMs && ts <= endMs;
    },
    [getTodayBounds],
  );

  useRealtimeTables<Record<string, unknown>>({
    channelKey: `reception:${profile?.clinic_id ?? 'none'}`,
    enabled: Boolean(profile?.clinic_id),
    debounceMs: 450,
    tables: [
      {
        table: 'appointments',
        filter: profile?.clinic_id ? `clinic_id=eq.${profile.clinic_id}` : undefined,
        shouldHandle: isRelevantAppointmentChange,
      },
      {
        table: 'waitlist',
        filter: profile?.clinic_id ? `clinic_id=eq.${profile.clinic_id}` : undefined,
      },
    ],
    onChange: (payload) => {
      if (payload.table === 'waitlist') {
        void loadWaitlistCount();
        return;
      }

      if (payload.eventType === 'DELETE') {
        const deletedId = payload.old?.id ? String(payload.old.id) : null;
        if (deletedId) {
          setAppointments((prev) => prev.filter((a) => a.id !== deletedId));
          return;
        }
      }

      if (payload.eventType === 'UPDATE' && payload.new?.id) {
        const updatedId = String(payload.new.id);
        const existing = appointmentsRef.current.find((a) => a.id === updatedId);
        if (
          existing &&
          (!payload.new.doctor_id || String(payload.new.doctor_id) === existing.doctors.id) &&
          (!payload.new.patient_id || String(payload.new.patient_id) === existing.patients.id) &&
          (!payload.new.service_id || String(payload.new.service_id) === existing.services.id)
        ) {
          if (payload.new.deleted_at) {
            setAppointments((prev) => prev.filter((a) => a.id !== updatedId));
            return;
          }
          setAppointments((prev) =>
            prev.map((a) =>
              a.id === updatedId
                ? {
                    ...a,
                    status: typeof payload.new?.status === 'string' ? payload.new.status : a.status,
                    start_time: typeof payload.new?.start_time === 'string' ? payload.new.start_time : a.start_time,
                    end_time: typeof payload.new?.end_time === 'string' ? payload.new.end_time : a.end_time,
                    notes: payload.new?.notes !== undefined ? (payload.new.notes as string | null) : a.notes,
                  }
                : a,
            ),
          );
          return;
        }
      }

      void loadTodayAppointments(true);
    },
  });

  useLocalRealtimeEvent('appointments', (detail) => {
    const info = detail as { appointmentId?: string; status?: string } | null;
    if (info?.appointmentId && info.status) {
      setAppointments((prev) =>
        prev.map((a) => (a.id === info.appointmentId ? { ...a, status: info.status! } : a)),
      );
      return;
    }
    void loadTodayAppointments(true);
  });

  const handleQuickAction = async (appointmentId: string, newStatus: AppointmentStatus): Promise<boolean> => {
    try {
      const res = await fetch(`/api/appointments/${appointmentId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          newStatus === 'cancelled'
            ? { status: newStatus, cancellation_reason: 'Cancelled at reception desk' }
            : { status: newStatus },
        ),
      });
      if (!res.ok) {
        const err = (await res.json()) as { message?: string };
        throw new Error(err.message || 'Failed to update');
      }
      setAppointments((prev) => prev.map((a) => (a.id === appointmentId ? { ...a, status: newStatus } : a)));
      emitLocalRealtimeEvent('appointments', { appointmentId, status: newStatus });
      setToast({ open: true, title: t(`appointment.status.${newStatus}`), variant: 'success' });
      return true;
    } catch (err: unknown) {
      setToast({
        open: true,
        title: t('common.error'),
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
      return false;
    }
  };

  const handleQrCheckedIn = (checkedIn: CheckedInAppointment, alreadyCheckedIn: boolean) => {
    const { startMs, endMs } = getTodayBounds();
    const startTs = new Date(checkedIn.start_time).getTime();
    const isToday = Number.isFinite(startTs) && startTs >= startMs && startTs <= endMs;

    setAppointments((prev) => {
      const exists = prev.some((a) => a.id === checkedIn.id);
      if (exists) {
        return prev.map((a) => (a.id === checkedIn.id ? { ...a, status: checkedIn.status } : a));
      }
      if (!isToday || !checkedIn.doctors || !checkedIn.patients || !checkedIn.services) {
        return prev;
      }
      return [
        ...prev,
        {
          id: checkedIn.id,
          appointment_number: checkedIn.appointment_number,
          start_time: checkedIn.start_time,
          end_time: checkedIn.end_time,
          status: checkedIn.status,
          notes: checkedIn.notes ?? null,
          doctors: {
            id: checkedIn.doctors.id,
            name: checkedIn.doctors.name,
            color: checkedIn.doctors.color ?? '#0E7A8B',
          },
          patients: {
            id: checkedIn.patients.id,
            name: checkedIn.patients.name,
            phone: checkedIn.patients.phone ?? null,
            gender: checkedIn.patients.gender ?? null,
          },
          services: {
            id: checkedIn.services.id,
            name: checkedIn.services.name,
            name_ar: checkedIn.services.name_ar ?? null,
            duration_minutes: checkedIn.services.duration_minutes,
          },
        },
      ];
    });

    emitLocalRealtimeEvent('appointments', {
      appointmentId: checkedIn.id,
      status: checkedIn.status,
    });
    setToast({
      open: true,
      title: alreadyCheckedIn ? t('reception.qrAlreadyCheckedIn') : t('reception.qrCheckedInSuccess'),
      description: checkedIn.patients?.name
        ? `${checkedIn.patients.name} · ${checkedIn.appointment_number}`
        : checkedIn.appointment_number,
      variant: 'success',
    });
  };

  const handleRunIntakeTriage = async () => {
    const selectedService = services.find((s) => s.id === triageServiceId);
    if (!selectedService || triageSymptoms.trim().length < 3) {
      setToast({
        open: true,
        title: t('reception.aiTriageInputRequired'),
        variant: 'error',
      });
      return;
    }

    setTriageLoading(true);
    try {
      const res = await fetch('/api/ai/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symptoms_or_notes: triageSymptoms.trim(),
          service_name: isAr && selectedService.name_ar ? selectedService.name_ar : selectedService.name,
          default_duration_minutes: selectedService.duration_minutes || 30,
          locale: isAr ? 'ar' : 'en',
        }),
      });
      const json = (await res.json()) as { data?: TriageResult; message?: string };
      if (!res.ok || !json.data) {
        throw new Error(json.message || t('common.error'));
      }
      setTriageResult(json.data);
    } catch (err: unknown) {
      setToast({
        open: true,
        title: t('common.error'),
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setTriageLoading(false);
    }
  };

  const handleRunAppointmentTriage = async (appt: Appointment) => {
    const notesText = (appt.notes || '').trim();
    if (notesText.length < 3) {
      setToast({
        open: true,
        title: t('reception.aiTriageNoNotes'),
        variant: 'error',
      });
      return;
    }

    setTriagingAppointmentId(appt.id);
    try {
      const res = await fetch('/api/ai/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appointment_id: appt.id,
          symptoms_or_notes: notesText,
          service_name: isAr && appt.services.name_ar ? appt.services.name_ar : appt.services.name,
          default_duration_minutes: appt.services.duration_minutes || 30,
          locale: isAr ? 'ar' : 'en',
        }),
      });
      const json = (await res.json()) as { data?: TriageResult; message?: string };
      if (!res.ok || !json.data) {
        throw new Error(json.message || t('common.error'));
      }
      setAppointmentTriages((prev) => ({ ...prev, [appt.id]: json.data! }));
    } catch (err: unknown) {
      setToast({
        open: true,
        title: t('common.error'),
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setTriagingAppointmentId(null);
    }
  };

  const handleApplySuggestedDuration = async (appt: Appointment, suggestedMinutes: number) => {
    setApplyingDurationId(appt.id);
    try {
      const start = new Date(appt.start_time);
      const nextEnd = new Date(start.getTime() + suggestedMinutes * 60_000).toISOString();
      const res = await fetch(`/api/appointments/${appt.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ end_time: nextEnd }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || t('common.error'));
      }
      setAppointments((prev) => prev.map((a) => (a.id === appt.id ? { ...a, end_time: nextEnd } : a)));
      setToast({
        open: true,
        title: t('reception.aiTriageDurationApplied', { minutes: suggestedMinutes }),
        variant: 'success',
      });
    } catch (err: unknown) {
      setToast({
        open: true,
        title: t('common.error'),
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setApplyingDurationId(null);
    }
  };

  const counts = SUMMARY_STATUSES.reduce((acc, status) => {
    acc[status] = appointments.filter((a) => a.status === status).length;
    return acc;
  }, {} as Record<string, number>);

  const q = patientSearch.trim().toLowerCase();
  const sorted = [...appointments]
    .filter((a) => {
      if (!q) return true;
      return (
        a.patients.name.toLowerCase().includes(q) ||
        (a.patients.phone ?? '').includes(q) ||
        a.doctors.name.toLowerCase().includes(q) ||
        a.appointment_number.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());

  const getQuickActions = (appt: Appointment) => {
    const status = appt.status as AppointmentStatus;
    const actions: { label: string; status: AppointmentStatus; variant?: 'primary' | 'secondary' | 'danger' | 'success' }[] = [];
    if (isValidTransition(status, 'checked_in')) actions.push({ label: t('reception.checkIn'), status: 'checked_in' });
    if (isValidTransition(status, 'waiting')) actions.push({ label: t('reception.markWaiting'), status: 'waiting' });
    if (isValidTransition(status, 'in_progress')) actions.push({ label: t('reception.startAppointment'), status: 'in_progress' });
    if (isValidTransition(status, 'completed')) actions.push({ label: t('reception.markCompleted'), status: 'completed', variant: 'success' });
    if (isValidTransition(status, 'no_show')) actions.push({ label: t('reception.markNoShow'), status: 'no_show', variant: 'danger' });
    if (isValidTransition(status, 'cancelled')) actions.push({ label: t('reception.cancelAppointment'), status: 'cancelled', variant: 'danger' });
    return actions;
  };

  if (!canManage && !can.view('appointment')) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('reception.title')}</h1>
        <Card className="py-8 text-center">
          <User className="mx-auto mb-3 h-10 w-10 text-slate-400 dark:text-slate-500" />
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {isAr ? 'لا تملك صلاحية الوصول إلى شاشة الاستقبال.' : 'You do not have permission to access the reception dashboard.'}
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('reception.title')}</h1>
          <p className="min-h-5 text-sm text-slate-500 dark:text-slate-400" suppressHydrationWarning>
            {todayDateLabel}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setScannerOpen(true)}
            >
              <QrCode className="me-2 h-4 w-4 text-[#0E7A8B] dark:text-[#3FA7B6]" />
              {t('reception.scanQrButton')}
            </Button>
          )}
          <button
            type="button"
            role="switch"
            aria-checked={aiTriageEnabled}
            onClick={handleToggleAiTriage}
            className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-sm font-medium transition-colors ${
              aiTriageEnabled
                ? 'border-[#0E7A8B] bg-[#0E7A8B]/10 text-[#0E7A8B] dark:border-[#3FA7B6] dark:bg-[#0E7A8B]/20 dark:text-[#3FA7B6]'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            <span>{t('reception.aiTriage')}</span>
            <span
              className={`inline-block h-2 w-2 rounded-full ${
                aiTriageEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
              }`}
            />
          </button>
          <Button type="button" variant="outline" onClick={() => router.push('/waitlist')}>
            <Clock3 className="me-2 h-4 w-4" />
            {t('nav.waitlist')} ({waitlistCount})
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => void Promise.all([loadTodayAppointments(true), loadWaitlistCount()])}
          >
            <RefreshCw className={`me-2 h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            {t('reports.refresh')}
          </Button>
          {canCreate && (
            <Button type="button" onClick={() => router.push('/appointments/new')} className="shadow-xs">
              <Plus className="me-2 h-4 w-4" />
              {t('appointment.new')}
            </Button>
          )}
        </div>
      </div>

      {/* Queue vs Nearby Lebanon Clinics Map View Switcher */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setActiveView('queue')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
            activeView === 'queue'
              ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          <ListTodo className="h-4 w-4" />
          <span>{t('reception.queueTab')}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveView('map')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
            activeView === 'map'
              ? 'bg-white text-[#0E7A8B] shadow-xs dark:bg-slate-800 dark:text-[#3FA7B6]'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          <MapIcon className="h-4 w-4" />
          <span>{t('reception.nearbyMapTab')}</span>
        </button>
      </div>

      {activeView === 'map' && profile?.clinic_id ? (
        <NearbyClinicsMapPanel clinicId={profile.clinic_id} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {SUMMARY_STATUSES.map((status) => (
          <Card key={status} className="p-4 text-center">
            <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{counts[status] ?? 0}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t(`appointment.status.${status}`)}</p>
          </Card>
        ))}
      </div>

      {aiTriageEnabled && (
        <Card className="border-[#0E7A8B]/30 bg-slate-50/70 p-5 dark:border-[#3FA7B6]/30 dark:bg-slate-900/90">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0E7A8B] text-white">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t('reception.aiTriageTitle')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('reception.aiTriageDesc')}</p>
              </div>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                {t('appointment.service')}
              </label>
              <select
                value={triageServiceId}
                onChange={(e) => setTriageServiceId(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#0E7A8B] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {services.map((svc) => (
                  <option key={svc.id} value={svc.id}>
                    {isAr && svc.name_ar ? svc.name_ar : svc.name} ({svc.duration_minutes}m)
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                {t('reception.aiTriageSymptomsLabel')}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={triageSymptoms}
                  onChange={(e) => setTriageSymptoms(e.target.value)}
                  maxLength={1000}
                  placeholder={t('reception.aiTriagePlaceholder')}
                  className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E7A8B] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500"
                />
                <Button
                  type="button"
                  loading={triageLoading}
                  onClick={() => void handleRunIntakeTriage()}
                  className="shrink-0"
                >
                  <Sparkles className="me-1.5 h-4 w-4" />
                  {t('reception.aiTriageAnalyze')}
                </Button>
              </div>
            </div>
          </div>

          {triageResult && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Badge variant={URGENCY_VARIANTS[triageResult.urgency]}>
                    {t(`reception.urgency.${triageResult.urgency}`)}
                  </Badge>
                  <span className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                    {t('reception.aiTriageSuggestedDuration', { minutes: triageResult.suggested_duration_minutes })}
                  </span>
                  {triageResult.suggested_buffer_minutes > 0 && (
                    <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      +{triageResult.suggested_buffer_minutes}m buffer
                    </span>
                  )}
                </div>
                {canCreate && triageServiceId && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      const params = new URLSearchParams({
                        serviceId: triageServiceId,
                        duration: String(triageResult.suggested_duration_minutes),
                        urgency: triageResult.urgency,
                        notes: triageSymptoms.trim(),
                      });
                      router.push(`/appointments/new?${params.toString()}`);
                    }}
                  >
                    <Plus className="me-1.5 h-3.5 w-3.5" />
                    {t('reception.aiTriageBookWithDuration', {
                      minutes: triageResult.suggested_duration_minutes,
                    })}
                  </Button>
                )}
              </div>
              <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
                {isAr ? triageResult.rationale_ar : triageResult.rationale}
              </p>
              {triageResult.red_flags.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                  {triageResult.red_flags.map((flag, i) => (
                    <Badge key={i} variant="warning" size="sm">
                      {flag}
                    </Badge>
                  ))}
                </div>
              )}
              <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">{triageResult.advisory_note}</p>
            </div>
          )}
        </Card>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
        <input
          type="text"
          placeholder={isAr ? 'ابحث في جدول اليوم بالاسم أو الهاتف أو الطبيب...' : "Filter today's timeline by patient, phone, doctor, or number..."}
          value={patientSearch}
          onChange={(e) => setPatientSearch(e.target.value)}
          className="h-10 w-full rounded-xl border border-slate-200 bg-white ps-10 pe-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#0E7A8B] focus:outline-none focus:ring-2 focus:ring-[#0E7A8B]/20 dark:border-slate-800 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500"
        />
        {patientSearch && (
          <button
            type="button"
            onClick={() => setPatientSearch('')}
            aria-label="Clear filter"
            className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : sorted.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Calendar className="h-10 w-10 text-slate-400 dark:text-slate-500" />}
            title={t('reception.noAppointments')}
            description={isAr ? 'لا توجد مواعيد مطابقة لهذا اليوم.' : 'No matching appointments scheduled for today.'}
            action={canCreate ? { label: t('appointment.book'), onClick: () => router.push('/appointments/new') } : undefined}
          />
        </Card>
      ) : (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t('reception.todayTimeline')}</h2>
          {sorted.map((appt) => {
            const start = new Date(appt.start_time);
            const end = new Date(appt.end_time);
            const currentDuration = Math.max(5, Math.round((end.getTime() - start.getTime()) / 60_000));
            const actions = getQuickActions(appt);
            const rowTriage = appointmentTriages[appt.id];
            return (
              <div
                key={appt.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-all hover:border-[#0E7A8B]/40 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3.5">
                    <div className="flex min-w-[64px] flex-col items-center justify-center rounded-xl bg-slate-100 px-3 py-2 text-center dark:bg-slate-800">
                      <span className="text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                        {start.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false })}
                      </span>
                      <span className="text-[10px] tabular-nums text-slate-400">{currentDuration}m</span>
                    </div>
                    <PatientAvatar name={appt.patients.name} seed={appt.patients.id} size="sm" shape="circle" className="mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => router.push(`/patients/${appt.patients.id}`)}
                          className="text-start text-sm font-semibold text-slate-900 transition-colors hover:text-[#0E7A8B] dark:text-white dark:hover:text-[#3FA7B6]"
                        >
                          {appt.patients.name}
                        </button>
                        <Badge variant={STATUS_VARIANTS[appt.status] ?? 'default'} size="sm">
                          {t(`appointment.status.${appt.status}`)}
                        </Badge>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className="flex items-center gap-1">
                          <Stethoscope className="h-3 w-3" />
                          <span style={{ color: appt.doctors.color || '#0E7A8B' }}>{appt.doctors.name}</span>
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {isAr && appt.services.name_ar ? appt.services.name_ar : appt.services.name}
                        </span>
                        {appt.patients.phone && (
                          <span className="flex items-center gap-1 tabular-nums">
                            <User className="h-3 w-3" />
                            {appt.patients.phone}
                          </span>
                        )}
                      </div>
                      {appt.notes && (
                        <p className="mt-1.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{appt.notes}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {aiTriageEnabled && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        loading={triagingAppointmentId === appt.id}
                        onClick={() => void handleRunAppointmentTriage(appt)}
                      >
                        <Sparkles className="me-1 h-3.5 w-3.5" />
                        {t('reception.aiTriageAnalyze')}
                      </Button>
                    )}
                    {canManage && actions.length > 0 && actions.slice(0, 3).map((action) => (
                      <Button
                        key={action.status}
                        type="button"
                        variant={action.variant ?? 'secondary'}
                        size="sm"
                        onClick={() => void handleQuickAction(appt.id, action.status)}
                      >
                        {action.label}
                      </Button>
                    ))}
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => router.push(`/patients/${appt.patients.id}`)}
                    >
                      <UserRound className="me-1.5 h-3.5 w-3.5" />
                      {t('reception.openPatient')}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => router.push(`/appointments/${appt.id}`)}
                      aria-label={t('appointment.details')}
                    >
                      <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                    </Button>
                  </div>
                </div>

                {aiTriageEnabled && rowTriage && (
                  <div className="mt-3 flex flex-col gap-2 rounded-xl border border-[#0E7A8B]/20 bg-[#0E7A8B]/5 p-3 sm:flex-row sm:items-center sm:justify-between dark:border-[#3FA7B6]/20 dark:bg-[#0E7A8B]/10">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={URGENCY_VARIANTS[rowTriage.urgency]} size="sm">
                          {t(`reception.urgency.${rowTriage.urgency}`)}
                        </Badge>
                        <span className="text-xs font-semibold tabular-nums text-slate-900 dark:text-white">
                          {t('reception.aiTriageSuggestedDuration', { minutes: rowTriage.suggested_duration_minutes })}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {isAr ? rowTriage.rationale_ar : rowTriage.rationale}
                      </p>
                    </div>
                    {canManage && rowTriage.suggested_duration_minutes !== currentDuration && (
                      <Button
                        type="button"
                        size="sm"
                        loading={applyingDurationId === appt.id}
                        onClick={() => void handleApplySuggestedDuration(appt, rowTriage.suggested_duration_minutes)}
                        className="shrink-0"
                      >
                        <Check className="me-1 h-3.5 w-3.5" />
                        {t('reception.aiTriageApplyDuration', { minutes: rowTriage.suggested_duration_minutes })}
                      </Button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
        </>
      )}

      {canManage && (
        <QrScannerModal
          open={scannerOpen}
          onOpenChange={setScannerOpen}
          onCheckedIn={handleQrCheckedIn}
          onStatusUpdate={handleQuickAction}
        />
      )}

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
