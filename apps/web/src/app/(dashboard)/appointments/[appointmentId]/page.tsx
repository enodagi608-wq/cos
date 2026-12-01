'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { usePermissions } from '@/lib/permissions/usePermissions';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Toast } from '@/components/ui/Toast';
import { Skeleton, CardSkeleton } from '@/components/ui/Skeleton';
import { PatientAvatar } from '@/components/ui/PatientAvatar';
import { isValidTransition, APPOINTMENT_STATUSES, type AppointmentStatus } from '@/lib/validators/appointment';
import {
  ArrowLeft, Calendar, Clock, User, Stethoscope, Phone, Mail,
  Edit3, XCircle, RotateCcw, UserX, CheckCircle, ChevronDown, History, ArrowRight,
} from 'lucide-react';

interface Doctor {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  color: string;
  specialty_id: string | null;
  license_number: string | null;
}

interface Patient {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  gender: string | null;
  birth_date: string | null;
  national_id: string | null;
  insurance_number: string | null;
  nationality: string | null;
  language: string | null;
}

interface Service {
  id: string;
  name: string;
  name_ar: string | null;
  duration_minutes: number;
  price: number;
  color: string;
}

interface StatusHistory {
  id: string;
  from_status: string | null;
  to_status: string;
  changed_by: string | null;
  reason: string | null;
  created_at: string;
}

interface RescheduleHistory {
  id: string;
  old_start_time: string;
  new_start_time: string;
  reason: string | null;
  changed_by: string | null;
  changed_by_patient_id: string | null;
  created_at: string;
}

interface Appointment {
  id: string;
  appointment_number: string;
  start_time: string;
  end_time: string;
  original_start_time?: string | null;
  status: AppointmentStatus;
  notes: string | null;
  cancellation_reason: string | null;
  source: string;
  timezone: string;
  total_occupied_minutes: number;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  cancelled_by: string | null;
  cancelled_at: string | null;
  doctors: Doctor;
  patients: Patient;
  services: Service;
  status_history: StatusHistory[];
  reschedule_history?: RescheduleHistory[];
}

interface Slot {
  start_time: string;
  end_time: string;
  available: boolean;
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

const STATUS_ACTIONS: { label: string; status: AppointmentStatus; icon: React.ReactNode }[] = [
  { label: 'Check In', status: 'checked_in', icon: <User className="h-4 w-4" /> },
  { label: 'Mark Waiting', status: 'waiting', icon: <Clock className="h-4 w-4" /> },
  { label: 'Start', status: 'in_progress', icon: <Stethoscope className="h-4 w-4" /> },
  { label: 'Complete', status: 'completed', icon: <CheckCircle className="h-4 w-4" /> },
  { label: 'No Show', status: 'no_show', icon: <UserX className="h-4 w-4" /> },
  { label: 'Reschedule', status: 'rescheduled', icon: <RotateCcw className="h-4 w-4" /> },
  { label: 'Cancel', status: 'cancelled', icon: <XCircle className="h-4 w-4" /> },
];

export default function AppointmentDetailPage() {
  const t = useTranslations();
  const params = useParams();
  const router = useRouter();
  const { profile } = useAuth();
  const { can } = usePermissions();
  const appointmentId = params.appointmentId as string;

  const [loading, setLoading] = useState(true);
  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'reschedule_history' | 'status_history'>('overview');
  const [notFound, setNotFound] = useState(false);
  const [editingNotes, setEditingNotes] = useState(false);
  const [notesText, setNotesText] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [statusModal, setStatusModal] = useState<{ open: boolean; status: AppointmentStatus | null }>({ open: false, status: null });
  const [cancelReason, setCancelReason] = useState('');
  const [rescheduleModal, setRescheduleModal] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleSlots, setRescheduleSlots] = useState<Slot[]>([]);
  const [selectedRescheduleSlot, setSelectedRescheduleSlot] = useState<Slot | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; title: string; description?: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const canEdit = can.manage('appointment');
  const canViewPatient = can.view('patient');

  useEffect(() => {
    if (!profile?.clinic_id || !appointmentId) return;
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/appointments/${appointmentId}`);
        if (!res.ok) {
          if (res.status === 404) setNotFound(true);
          throw new Error('Failed to load appointment');
        }
        const data = await res.json();
        setAppointment(data);
        setNotesText(data.notes || '');
      } catch {
        setToast({ open: true, title: t('common.error'), variant: 'error' });
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [appointmentId, profile, t]);

  const handleStatusChange = async (newStatus: AppointmentStatus) => {
    if (!appointment) return;
    if (newStatus !== 'cancelled' && newStatus !== 'rescheduled') {
      await performStatusUpdate(newStatus);
    } else {
      setStatusModal({ open: true, status: newStatus });
    }
  };

  const performStatusUpdate = async (newStatus: AppointmentStatus, extra?: Record<string, unknown>) => {
    if (!appointment) return;
    try {
      const body: Record<string, unknown> = { status: newStatus, ...extra };
      const res = await fetch(`/api/appointments/${appointmentId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Failed to update status');
      }
      const updated = await res.json();
      const refreshRes = await fetch(`/api/appointments/${appointmentId}`, { cache: 'no-store' }).catch(() => null);
      if (refreshRes?.ok) {
        setAppointment(await refreshRes.json());
      } else {
        setAppointment((prev) => (prev ? { ...prev, ...updated } : updated));
      }
      setStatusModal({ open: false, status: null });
      setCancelReason('');
      setRescheduleModal(false);
      setRescheduleSlots([]);
      setSelectedRescheduleSlot(null);
      setToast({ open: true, title: `Status changed to ${newStatus.replace('_', ' ')}`, variant: 'success' });
    } catch (err: unknown) {
      setToast({ open: true, title: 'Failed to update status', description: err instanceof Error ? err.message : undefined, variant: 'error' });
    }
  };

  const handleCancelConfirm = () => {
    if (!appointment || !cancelReason.trim()) return;
    performStatusUpdate('cancelled', { cancellation_reason: cancelReason });
  };

  const handleRescheduleConfirm = async () => {
    if (!appointment || !selectedRescheduleSlot) return;
    await performStatusUpdate('rescheduled', {
      start_time: selectedRescheduleSlot.start_time,
      end_time: selectedRescheduleSlot.end_time,
    });
  };

  const loadRescheduleSlots = async () => {
    if (!appointment || !rescheduleDate) return;
    setLoadingSlots(true);
    setSelectedRescheduleSlot(null);
    try {
      const res = await fetch(`/api/appointments/slots?doctor_id=${appointment.doctors.id}&date=${rescheduleDate}`);
      const data = await res.json();
      if (Array.isArray(data.data)) setRescheduleSlots(data.data.filter((s: Slot) => s.available));
      else setRescheduleSlots([]);
    } catch {
      setToast({ open: true, title: 'Failed to load slots', variant: 'error' });
    } finally {
      setLoadingSlots(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!appointment) return;
    setSavingNotes(true);
    try {
      const res = await fetch(`/api/appointments/${appointmentId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: notesText || null }),
      });
      if (!res.ok) throw new Error('Failed to update notes');
      setAppointment((prev) => prev ? { ...prev, notes: notesText || null } : null);
      setToast({ open: true, title: 'Notes saved', variant: 'success' });
    } catch {
      setToast({ open: true, title: 'Failed to save notes', variant: 'error' });
    } finally {
      setSavingNotes(false);
      setEditingNotes(false);
    }
  };

  const calculateAge = (birthDate: string): number => {
    const birth = new Date(birthDate);
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const monthDiff = today.getMonth() - birth.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) age--;
    return age;
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <CardSkeleton />
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      </div>
    );
  }

  if (notFound || !appointment) {
    return (
      <div className="space-y-6">
        <Button variant="ghost" onClick={() => router.push('/appointments')}>
          <ArrowLeft className="rtl-flip me-2 h-4 w-4" />
          Back to Appointments
        </Button>
        <Card className="py-12 text-center">
          <Calendar className="mx-auto mb-3 h-12 w-12 text-slate-400 dark:text-slate-500" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Appointment not found</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">The appointment you are looking for does not exist or has been removed.</p>
          <Button className="mt-4" onClick={() => router.push('/appointments')}>View All Appointments</Button>
        </Card>
      </div>
    );
  }

  const startTime = new Date(appointment.start_time);
  const endTime = new Date(appointment.end_time);
  const validTransitions = APPOINTMENT_STATUSES.filter((s) => isValidTransition(appointment.status, s));
  const tz = appointment.timezone || undefined;
  const formatClinicDateTime = (iso: string) => {
    const dt = new Date(iso);
    try {
      return dt.toLocaleString('en-US', {
        ...(tz ? { timeZone: tz } : {}),
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
    } catch {
      return dt.toLocaleString('en-US');
    }
  };
  const dateStr = (() => {
    try {
      return startTime.toLocaleDateString('en-US', {
        ...(tz ? { timeZone: tz } : {}),
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch {
      return startTime.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    }
  })();
  const timeStr = (() => {
    try {
      return `${startTime.toLocaleTimeString('en-US', { ...(tz ? { timeZone: tz } : {}), hour: '2-digit', minute: '2-digit', hour12: false })} - ${endTime.toLocaleTimeString('en-US', { ...(tz ? { timeZone: tz } : {}), hour: '2-digit', minute: '2-digit', hour12: false })}`;
    } catch {
      return `${startTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })} - ${endTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })}`;
    }
  })();
  const rescheduleHistory = appointment.reschedule_history ?? [];
  const originalStartTime = appointment.original_start_time ?? rescheduleHistory[0]?.old_start_time ?? appointment.start_time;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => router.push('/appointments')}>
            <ArrowLeft className="rtl-flip h-5 w-5" />
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900 tabular-nums dark:text-white">{appointment.appointment_number}</h1>
              <Badge variant={STATUS_VARIANTS[appointment.status] ?? 'default'} size="md">{appointment.status.replace('_', ' ')}</Badge>
            </div>
            <p className="text-sm text-slate-500 tabular-nums dark:text-slate-400">Created {new Date(appointment.created_at).toLocaleDateString()}</p>
          </div>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            {STATUS_ACTIONS.filter((a) => validTransitions.includes(a.status)).map((action) => (
              <Button
                key={action.status}
                variant={action.status === 'cancelled' ? 'danger' : action.status === 'completed' ? 'success' : 'secondary'}
                size="sm"
                onClick={() => handleStatusChange(action.status)}
              >
                {action.icon}
                <span className="ms-1.5">{action.label}</span>
              </Button>
            ))}
          </div>
        )}
      </div>

      <div
        role="tablist"
        aria-label={t('appointment.details')}
        className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800"
      >
        {[
          { id: 'overview' as const, label: t('appointment.detail.tabs.overview'), count: null },
          { id: 'reschedule_history' as const, label: t('appointment.detail.tabs.rescheduleHistory'), count: rescheduleHistory.length },
          { id: 'status_history' as const, label: t('appointment.detail.tabs.statusHistory'), count: appointment.status_history.length },
        ].map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-[#0E7A8B] text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== null && (
                <span
                  className={`rounded-lg px-1.5 py-0.5 text-xs tabular-nums ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-white text-slate-700 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <Card title="Patient">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <PatientAvatar name={appointment.patients.name} seed={appointment.patients.id} size="md" shape="circle" />
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{appointment.patients.name}</p>
                    {appointment.patients.gender && appointment.patients.birth_date && (
                      <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">{appointment.patients.gender} · {calculateAge(appointment.patients.birth_date)} yrs</p>
                    )}
                  </div>
                </div>
                <div className="space-y-1.5 text-sm">
                  {appointment.patients.phone && (
                    <div className="flex items-center gap-2 text-slate-500 tabular-nums dark:text-slate-400">
                      <Phone className="h-3.5 w-3.5 shrink-0" />
                      <span>{appointment.patients.phone}</span>
                    </div>
                  )}
                  {appointment.patients.email && (
                    <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                      <Mail className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{appointment.patients.email}</span>
                    </div>
                  )}
                </div>
                {canViewPatient && (
                  <Button variant="ghost" size="sm" onClick={() => router.push(`/patients/${appointment.patients.id}`)}>
                    <User className="me-1.5 h-3.5 w-3.5" />
                    View Profile
                  </Button>
                )}
              </div>
            </Card>

            <Card title="Doctor">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                    style={{ backgroundColor: appointment.doctors.color || '#0E7A8B' }}
                  >
                    {appointment.doctors.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{appointment.doctors.name}</p>
                  </div>
                </div>
                {appointment.doctors.email && (
                  <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                    <Mail className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{appointment.doctors.email}</span>
                  </div>
                )}
                {appointment.doctors.phone && (
                  <div className="flex items-center gap-2 text-sm text-slate-500 tabular-nums dark:text-slate-400">
                    <Phone className="h-3.5 w-3.5 shrink-0" />
                    <span>{appointment.doctors.phone}</span>
                  </div>
                )}
              </div>
            </Card>

            <Card title="Service">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: (appointment.services.color || '#0E7A8B') + '20' }}>
                  <div className="h-3 w-3 rounded-full" style={{ backgroundColor: appointment.services.color || '#0E7A8B' }} />
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{appointment.services.name}</p>
                  <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">{appointment.services.duration_minutes} min | ${appointment.services.price}</p>
                </div>
              </div>
            </Card>
          </div>

          <Card title="Time">
            <div className="space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <Calendar className="h-5 w-5 shrink-0 text-[#0E7A8B] dark:text-[#3FA7B6]" />
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{dateStr}</p>
                    <div className="flex items-center gap-2 text-sm text-slate-500 tabular-nums dark:text-slate-400">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      <span>{timeStr}</span>
                    </div>
                  </div>
                </div>
                <div className="text-sm text-slate-500 tabular-nums dark:text-slate-400">
                  Duration: <span className="font-medium text-slate-900 dark:text-white">{appointment.total_occupied_minutes} min</span>
                  <span className="ms-2">({appointment.timezone || 'UTC'})</span>
                </div>
              </div>
              {rescheduleHistory.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-purple-200 bg-purple-50/70 px-3.5 py-2.5 text-xs text-purple-900 dark:border-purple-900/50 dark:bg-purple-950/30 dark:text-purple-200">
                  <span>
                    {t('appointment.detail.rescheduledSummary', {
                      count: rescheduleHistory.length,
                      original: formatClinicDateTime(originalStartTime),
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('reschedule_history')}
                    className="font-semibold text-[#0E7A8B] hover:underline dark:text-[#3FA7B6]"
                  >
                    {t('appointment.detail.viewRescheduleHistory')}
                  </button>
                </div>
              )}
            </div>
          </Card>

          <Card title="Notes">
            {editingNotes ? (
              <div className="space-y-3">
                <textarea
                  value={notesText}
                  onChange={(e) => setNotesText(e.target.value)}
                  rows={4}
                  maxLength={2000}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus-visible:ring-[#3FA7B6]"
                  placeholder="Add notes about this appointment..."
                />
                <div className="flex gap-2">
                  <Button size="sm" loading={savingNotes} onClick={handleSaveNotes}>Save</Button>
                  <Button variant="secondary" size="sm" onClick={() => { setEditingNotes(false); setNotesText(appointment.notes || ''); }}>Cancel</Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">{appointment.notes || 'No notes added.'}</p>
                {canEdit && (
                  <Button variant="ghost" size="sm" onClick={() => setEditingNotes(true)}>
                    <Edit3 className="me-1.5 h-3.5 w-3.5" />
                    Edit Notes
                  </Button>
                )}
              </div>
            )}
          </Card>
        </div>
      )}

      {activeTab === 'reschedule_history' && (
        <Card title={t('appointment.detail.rescheduleHistoryTitle')}>
          <div className="space-y-5">
            <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40 sm:grid-cols-3">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t('appointment.detail.originalDateTime')}
                </p>
                <p className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                  {formatClinicDateTime(originalStartTime)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t('appointment.detail.currentDateTime')}
                </p>
                <p className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                  {formatClinicDateTime(appointment.start_time)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t('appointment.detail.totalReschedules')}
                </p>
                <p className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                  {rescheduleHistory.length}
                </p>
              </div>
            </div>

            {rescheduleHistory.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center dark:border-slate-800">
                <History className="mb-2 h-8 w-8 text-slate-400 dark:text-slate-500" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  {t('appointment.detail.noReschedules')}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {t('appointment.detail.noReschedulesDesc')}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {rescheduleHistory.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-purple-100 text-xs font-bold text-purple-700 dark:bg-purple-900/40 dark:text-purple-300">
                        #{idx + 1}
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium tabular-nums text-slate-700 line-through decoration-slate-400 dark:bg-slate-800 dark:text-slate-300">
                            {formatClinicDateTime(item.old_start_time)}
                          </span>
                          <ArrowRight className="rtl-flip h-4 w-4 text-slate-400" />
                          <span className="rounded-lg bg-[#0E7A8B]/10 px-2.5 py-1 font-semibold tabular-nums text-[#0E7A8B] dark:bg-[#0E7A8B]/20 dark:text-[#3FA7B6]">
                            {formatClinicDateTime(item.new_start_time)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <Badge variant="default" size="sm">
                            {item.changed_by_patient_id
                              ? t('appointment.detail.actorPatient')
                              : t('appointment.detail.actorStaff')}
                          </Badge>
                          {item.reason && <span>{item.reason}</span>}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {formatClinicDateTime(item.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      )}

      {activeTab === 'status_history' && (
        <Card title="Status History">
          {appointment.status_history.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">No status changes recorded.</p>
          ) : (
            <div className="space-y-2">
              {appointment.status_history.map((h) => (
                <div key={h.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800">
                    <ChevronDown className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={STATUS_VARIANTS[h.from_status || ''] ?? 'default'} size="sm">{h.from_status || '—'}</Badge>
                      <span className="text-slate-400 dark:text-slate-500">→</span>
                      <Badge variant={STATUS_VARIANTS[h.to_status] ?? 'default'} size="sm">{h.to_status}</Badge>
                    </div>
                    {h.reason && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{h.reason}</p>}
                  </div>
                  <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">{new Date(h.created_at).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <Modal
        open={statusModal.open && statusModal.status === 'cancelled'}
        onOpenChange={(open) => { if (!open) setStatusModal((prev) => ({ ...prev, open: false })); }}
        title="Cancel Appointment"
        description="Provide a reason for cancelling this appointment."
      >
        <div className="space-y-4">
          <textarea
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="Reason for cancellation (required)..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus-visible:ring-[#3FA7B6]"
          />
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setStatusModal({ open: false, status: null })}>Keep</Button>
            <Button variant="danger" disabled={!cancelReason.trim()} onClick={handleCancelConfirm}>Cancel Appointment</Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={rescheduleModal}
        onOpenChange={(open) => { if (!open) { setRescheduleModal(false); setRescheduleSlots([]); setSelectedRescheduleSlot(null); }}}
        title="Reschedule Appointment"
        description="Select a new date and time for this appointment."
      >
        <div className="space-y-4">
          <input
            type="date"
            value={rescheduleDate}
            min={new Date().toISOString().split('T')[0]}
            onChange={(e) => setRescheduleDate(e.target.value)}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus-visible:ring-[#3FA7B6]"
          />
          <Button variant="secondary" size="sm" disabled={!rescheduleDate} loading={loadingSlots} onClick={loadRescheduleSlots}>
            Check Availability
          </Button>
          {rescheduleSlots.length > 0 && (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {rescheduleSlots.map((slot, i) => {
                const st = new Date(slot.start_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
                const et = new Date(slot.end_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
                return (
                  <button
                    key={i}
                    onClick={() => setSelectedRescheduleSlot(slot)}
                    className={`rounded-xl border p-2 text-center text-sm tabular-nums transition-colors ${
                      selectedRescheduleSlot?.start_time === slot.start_time
                        ? 'border-[#0E7A8B] bg-[#0E7A8B] text-white'
                        : 'border-slate-200 text-slate-900 hover:border-[#0E7A8B] dark:border-slate-700 dark:text-slate-100 dark:hover:border-[#3FA7B6]'
                    }`}
                  >
                    {st}<br /><span className="text-xs opacity-75">{et}</span>
                  </button>
                );
              })}
            </div>
          )}
          {!loadingSlots && rescheduleDate && rescheduleSlots.length === 0 && (
            <p className="text-sm text-slate-500 dark:text-slate-400">No available slots for this date.</p>
          )}
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => { setRescheduleModal(false); setRescheduleSlots([]); setSelectedRescheduleSlot(null); }}>Cancel</Button>
            <Button disabled={!selectedRescheduleSlot} onClick={handleRescheduleConfirm}>Reschedule</Button>
          </div>
        </div>
      </Modal>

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
