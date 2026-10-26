'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { usePermissions } from '@/lib/permissions/usePermissions';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Toast } from '@/components/ui/Toast';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { isValidTransition, type AppointmentStatus } from '@/lib/validators/appointment';
import {
  Calendar, Clock, User, Stethoscope, Plus, Search, ArrowRight, RefreshCw,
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

const SUMMARY_STATUSES = ['pending', 'confirmed', 'checked_in', 'waiting', 'in_progress'] as const;

export default function ReceptionDashboardPage() {
  const t = useTranslations();
  const router = useRouter();
  const { profile } = useAuth();
  const { can } = usePermissions();
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [loading, setLoading] = useState(true);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [patientSearch, setPatientSearch] = useState('');
  const [toast, setToast] = useState<{ open: boolean; title: string; description?: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const canCreate = can.manage('appointment') || can.create('patient');
  const canManage = can.manage('appointment');

  const getTodayRange = useCallback(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return {
      date_from: start.toISOString(),
      date_to: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).toISOString(),
    };
  }, []);

  const loadAppointments = useCallback(async () => {
    if (!profile?.clinic_id) return;
    setLoading(true);
    try {
      const { date_from, date_to } = getTodayRange();
      const params = new URLSearchParams({ date_from, date_to, page_size: '200' });
      const res = await fetch(`/api/appointments?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error('Failed to load');
      setAppointments(Array.isArray(data.data) ? data.data : []);
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [profile, getTodayRange, t]);

  useEffect(() => {
    loadAppointments();
    intervalRef.current = setInterval(loadAppointments, 30000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [loadAppointments]);

  const handleQuickAction = async (appointmentId: string, newStatus: AppointmentStatus) => {
    try {
      const res = await fetch(`/api/appointments/${appointmentId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Failed to update');
      }
      setAppointments((prev) => prev.map((a) => a.id === appointmentId ? { ...a, status: newStatus } : a));
      setToast({ open: true, title: `Status changed to ${newStatus.replace('_', ' ')}`, variant: 'success' });
    } catch (err: unknown) {
      setToast({ open: true, title: 'Failed to update', description: err instanceof Error ? err.message : undefined, variant: 'error' });
    }
  };

  const counts = SUMMARY_STATUSES.reduce((acc, status) => {
    acc[status] = appointments.filter((a) => a.status === status).length;
    return acc;
  }, {} as Record<string, number>);

  const sorted = [...appointments].sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());

  const getQuickActions = (appt: Appointment) => {
    const status = appt.status as AppointmentStatus;
    const actions: { label: string; status: AppointmentStatus; variant?: 'primary' | 'secondary' | 'danger' | 'success' }[] = [];
    if (isValidTransition(status, 'checked_in')) actions.push({ label: 'Check In', status: 'checked_in' });
    if (isValidTransition(status, 'waiting')) actions.push({ label: 'Mark Waiting', status: 'waiting' });
    if (isValidTransition(status, 'in_progress')) actions.push({ label: 'Start', status: 'in_progress' });
    if (isValidTransition(status, 'completed')) actions.push({ label: 'Complete', status: 'completed', variant: 'success' });
    if (isValidTransition(status, 'no_show')) actions.push({ label: 'No Show', status: 'no_show', variant: 'danger' });
    if (isValidTransition(status, 'cancelled')) actions.push({ label: 'Cancel', status: 'cancelled', variant: 'danger' });
    return actions;
  };

  if (!canManage && !can.view('appointment')) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Reception</h1>
        <Card className="py-8 text-center">
          <User className="mx-auto mb-3 h-10 w-10 text-slate-400 dark:text-slate-500" />
          <p className="text-sm text-slate-500 dark:text-slate-400">You do not have permission to access the reception dashboard.</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Reception</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={loadAppointments}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
          {canCreate && (
            <Button onClick={() => router.push('/appointments/new')} className="shadow-sm">
              <Plus className="mr-2 h-4 w-4" />
              Quick Book
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {SUMMARY_STATUSES.map((status) => (
          <Card key={status} className="p-4 text-center">
            <p className="text-2xl font-bold text-slate-900 dark:text-white">{counts[status] ?? 0}</p>
            <p className="mt-1 text-xs text-slate-500 capitalize dark:text-slate-400">{status.replace('_', ' ')}</p>
          </Card>
        ))}
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
        <input
          type="text"
          placeholder="Search patients to book a new appointment..."
          value={patientSearch}
          onChange={(e) => setPatientSearch(e.target.value)}
          onFocus={() => router.push('/appointments/new')}
          className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500"
        />
      </div>

      {loading ? (
        <div className="grid gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : sorted.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Calendar className="h-10 w-10 text-slate-400 dark:text-slate-500" />}
            title="Quiet day"
            description="No appointments scheduled for today."
            action={canCreate ? { label: 'Book Appointment', onClick: () => router.push('/appointments/new') } : undefined}
          />
        </Card>
      ) : (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Today&apos;s Timeline</h2>
          {sorted.map((appt) => {
            const start = new Date(appt.start_time);
            const actions = getQuickActions(appt);
            return (
              <div
                key={appt.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-all hover:border-primary-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-primary-700/60"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-4">
                    <div className="flex flex-col items-center justify-center rounded-xl bg-slate-100 px-3 py-2 text-center min-w-[60px] dark:bg-slate-800">
                      <span className="text-lg font-bold text-slate-900 dark:text-white">{start.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">{appt.patients.name}</span>
                        <Badge variant={STATUS_VARIANTS[appt.status] ?? 'default'} size="sm">{appt.status.replace('_', ' ')}</Badge>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className="flex items-center gap-1">
                          <Stethoscope className="h-3 w-3" />
                          <span style={{ color: appt.doctors.color || '#2563EB' }}>{appt.doctors.name}</span>
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {appt.services.name}
                        </span>
                        {appt.patients.phone && (
                          <span className="flex items-center gap-1">
                            <User className="h-3 w-3" />
                            {appt.patients.phone}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  {canManage && actions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {actions.slice(0, 3).map((action) => (
                        <Button
                          key={action.status}
                          variant={action.variant ?? 'secondary'}
                          size="sm"
                          onClick={() => handleQuickAction(appt.id, action.status)}
                        >
                          {action.label}
                        </Button>
                      ))}
                      <Button variant="ghost" size="icon" onClick={() => router.push(`/appointments/${appt.id}`)}>
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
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
