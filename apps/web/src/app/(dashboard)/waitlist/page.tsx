'use client';

import { useState, useEffect, useCallback } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { useRealtimeTable } from '@/lib/realtime/useRealtimeChannel';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Toast } from '@/components/ui/Toast';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Clock3, Plus, Bell, CalendarPlus, Trash2 } from 'lucide-react';

interface WaitlistEntry {
  id: string;
  doctor_id: string;
  patient_id: string;
  service_id: string;
  requested_date: string;
  priority: 'low' | 'normal' | 'high';
  status: 'waiting' | 'notified' | 'booked' | 'removed';
  notes: string | null;
  doctors: { id: string; name: string } | null;
  patients: { id: string; name: string; phone: string | null } | null;
  services: { id: string; name: string; name_ar: string | null } | null;
}

interface SelectOption {
  id: string;
  name: string;
  phone?: string | null;
}

const PRIORITY_VARIANTS: Record<string, 'default' | 'warning' | 'danger'> = {
  low: 'default',
  normal: 'warning',
  high: 'danger',
};

const STATUS_VARIANTS: Record<string, 'default' | 'warning' | 'primary' | 'success' | 'danger'> = {
  waiting: 'warning',
  notified: 'primary',
  booked: 'success',
  removed: 'default',
};

export default function WaitlistPage() {
  const t = useTranslations();
  const locale = useLocale();
  const isAr = locale === 'ar';
  const router = useRouter();
  const { profile } = useAuth();

  const [entries, setEntries] = useState<WaitlistEntry[]>([]);
  const [statusFilter, setStatusFilter] = useState<'waiting' | 'notified' | 'booked'>('waiting');
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);

  const [patients, setPatients] = useState<SelectOption[]>([]);
  const [doctors, setDoctors] = useState<SelectOption[]>([]);
  const [services, setServices] = useState<SelectOption[]>([]);

  const [patientId, setPatientId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [requestedDate, setRequestedDate] = useState(() => new Date().toISOString().split('T')[0]!);
  const [priority, setPriority] = useState<'low' | 'normal' | 'high'>('normal');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({
    open: false,
    title: '',
  });

  const load = useCallback(
    async (silent = false) => {
      if (!profile?.clinic_id) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      try {
        const res = await fetch(`/api/waitlist?status=${statusFilter}&page_size=100`, { cache: 'no-store' });
        const json = (await res.json()) as { data?: WaitlistEntry[] };
        setEntries(Array.isArray(json.data) ? json.data : []);
      } catch {
        if (!silent) {
          setToast({ open: true, title: t('common.error'), variant: 'error' });
        }
      } finally {
        setLoading(false);
      }
    },
    [profile?.clinic_id, statusFilter, t],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useRealtimeTable<Record<string, unknown>>({
    table: 'waitlist',
    filter: profile?.clinic_id ? `clinic_id=eq.${profile.clinic_id}` : undefined,
    enabled: Boolean(profile?.clinic_id),
    debounceMs: 500,
    shouldHandle: (payload) => {
      const nextStatus = payload.new?.status;
      const prevStatus = payload.old?.status;
      if (!nextStatus && !prevStatus) return true;
      return nextStatus === statusFilter || prevStatus === statusFilter;
    },
    onChange: (payload) => {
      if (payload.eventType === 'DELETE' && payload.old?.id) {
        const deletedId = String(payload.old.id);
        setEntries((prev) => prev.filter((item) => item.id !== deletedId));
        return;
      }
      void load(true);
    },
  });

  const openAddModal = async () => {
    setAddOpen(true);
    if (patients.length === 0) {
      const [pRes, dRes, sRes] = await Promise.all([
        fetch('/api/patients?page_size=100').then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/doctors?page_size=100').then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/services?page_size=100').then((r) => r.json()).catch(() => ({ data: [] })),
      ]);
      setPatients(Array.isArray(pRes.data) ? pRes.data : []);
      setDoctors(Array.isArray(dRes.data) ? dRes.data : []);
      setServices(Array.isArray(sRes.data) ? sRes.data : []);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientId || !doctorId || !serviceId) return;
    setSaving(true);
    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patient_id: patientId,
          doctor_id: doctorId,
          service_id: serviceId,
          requested_date: requestedDate,
          priority,
          notes,
        }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { message?: string };
        setToast({ open: true, title: json.message ?? t('common.error'), variant: 'error' });
        return;
      }
      setAddOpen(false);
      setPatientId('');
      setDoctorId('');
      setServiceId('');
      setNotes('');
      setToast({ open: true, title: t('common.saved'), variant: 'success' });
      void load();
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (id: string, status: 'notified' | 'booked') => {
    const res = await fetch('/api/waitlist', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) {
      setToast({ open: true, title: t('common.saved'), variant: 'success' });
      void load();
    } else {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    }
  };

  const removeEntry = async (id: string) => {
    const res = await fetch(`/api/waitlist?id=${id}`, { method: 'DELETE' });
    if (res.ok) {
      setToast({ open: true, title: t('common.saved'), variant: 'success' });
      void load();
    } else {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('waitlist.title')}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('waitlist.subtitle')}</p>
        </div>
        <Button type="button" onClick={() => void openAddModal()}>
          <Plus className="me-1.5 h-4 w-4" />
          {t('waitlist.add')}
        </Button>
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap gap-2">
          {(['waiting', 'notified', 'booked'] as const).map((st) => (
            <Button
              key={st}
              type="button"
              size="sm"
              variant={statusFilter === st ? 'primary' : 'secondary'}
              onClick={() => setStatusFilter(st)}
            >
              {t(`waitlist.status.${st}`)}
            </Button>
          ))}
        </div>

        {loading ? (
          <TableSkeleton rows={5} />
        ) : entries.length === 0 ? (
          <EmptyState
            icon={<Clock3 className="h-10 w-10 text-slate-400" />}
            title={t('waitlist.empty')}
            description={t('waitlist.emptyDesc')}
            action={{
              label: t('waitlist.add'),
              onClick: () => void openAddModal(),
              icon: <Plus className="h-4 w-4" />,
            }}
          />
        ) : (
          <div className="space-y-2.5">
            {entries.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {item.patients?.name ?? t('common.unknown')}
                    </span>
                    <Badge variant={PRIORITY_VARIANTS[item.priority] ?? 'default'} size="sm">
                      {t(`waitlist.priority.${item.priority}`)}
                    </Badge>
                    <Badge variant={STATUS_VARIANTS[item.status] ?? 'default'} size="sm">
                      {t(`waitlist.status.${item.status}`)}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {item.doctors?.name ?? t('waitlist.anyDoctor')} ·{' '}
                    {isAr && item.services?.name_ar ? item.services.name_ar : item.services?.name} ·{' '}
                    <span className="tabular-nums">{item.requested_date}</span>
                    {item.patients?.phone ? ` · ${item.patients.phone}` : ''}
                  </p>
                  {item.notes && <p className="text-xs text-slate-600 dark:text-slate-300">{item.notes}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {item.status === 'waiting' && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => void updateStatus(item.id, 'notified')}
                    >
                      <Bell className="me-1.5 h-3.5 w-3.5" />
                      {t('waitlist.notify')}
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    onClick={() =>
                      router.push(
                        `/appointments/new?patient_id=${item.patient_id}&doctor_id=${item.doctor_id}&service_id=${item.service_id}`,
                      )
                    }
                  >
                    <CalendarPlus className="me-1.5 h-3.5 w-3.5" />
                    {t('waitlist.bookSlot')}
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => void removeEntry(item.id)}
                    aria-label={t('common.remove')}
                  >
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal open={addOpen} onOpenChange={setAddOpen} title={t('waitlist.add')}>
        <form onSubmit={handleAdd} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-900 dark:text-slate-100">{t('waitlist.patient')}</label>
            <select
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              required
              className="form-input h-10 w-full text-sm"
            >
              <option value="">{t('communication.notifications.selectPatient')}</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.phone ? `(${p.phone})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-900 dark:text-slate-100">{t('waitlist.doctor')}</label>
              <select
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                required
                className="form-input h-10 w-full text-sm"
              >
                <option value="">{t('appointment.slot.selectDoctor')}</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-900 dark:text-slate-100">{t('waitlist.service')}</label>
              <select
                value={serviceId}
                onChange={(e) => setServiceId(e.target.value)}
                required
                className="form-input h-10 w-full text-sm"
              >
                <option value="">{t('appointment.wizard.selectService')}</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {t('waitlist.requestedDate')}
              </label>
              <input
                type="date"
                value={requestedDate}
                onChange={(e) => setRequestedDate(e.target.value)}
                required
                className="form-input h-10 w-full text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {t('waitlist.priorityLabel')}
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'low' | 'normal' | 'high')}
                className="form-input h-10 w-full text-sm"
              >
                <option value="low">{t('waitlist.priority.low')}</option>
                <option value="normal">{t('waitlist.priority.normal')}</option>
                <option value="high">{t('waitlist.priority.high')}</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-900 dark:text-slate-100">{t('waitlist.notes')}</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="form-input h-10 w-full text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={saving}>
              {t('waitlist.add')}
            </Button>
          </div>
        </form>
      </Modal>

      <Toast
        open={toast.open}
        title={toast.title}
        variant={toast.variant}
        onOpenChange={() => setToast({ open: false, title: '' })}
      />
    </div>
  );
}
