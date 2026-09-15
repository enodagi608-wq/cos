'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { usePermissions } from '@/lib/permissions/usePermissions';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Toast } from '@/components/ui/Toast';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Calendar, Plus, Search, ChevronLeft, ChevronRight, Clock, User, Stethoscope } from 'lucide-react';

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

export default function AppointmentsPage() {
  const t = useTranslations();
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
  const [timeTab, setTimeTab] = useState<string>('all');
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const canCreate = can.manage('appointment') || can.create('patient');

  useEffect(() => {
    if (!profile?.clinic_id) return;
    fetch('/api/doctors?page_size=500')
      .then((r) => r.json())
      .then((d) => { if (Array.isArray(d.data)) setDoctors(d.data.map((doc: { id: string; name: string }) => ({ id: doc.id, name: doc.name }))); })
      .catch(() => {});
  }, [profile]);

  const getDateParams = useCallback(() => {
    const now = new Date();
    const today = now.toISOString().split('T')[0];
    switch (timeTab) {
      case 'today':
        return { date_from: today, date_to: today + 'T23:59:59Z' };
      case 'upcoming':
        return { date_from: today };
      case 'past':
        return { date_to: now.toISOString() };
      default:
        return {};
    }
  }, [timeTab]);

  const loadAppointments = useCallback(async () => {
    setLoading(true);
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

      const res = await fetch(`/api/appointments?${params}`);
      const data: ListResponse = await res.json();
      if (!res.ok) throw new Error('Failed to load appointments');
      setAppointments(data.data);
      setTotal(data.total);
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [profile, page, pageSize, search, statusFilter, doctorFilter, getDateParams, t]);

  useEffect(() => {
    if (profile?.clinic_id) loadAppointments();
  }, [loadAppointments, profile?.clinic_id]);

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">{t('nav.appointments')}</h1>
          <p className="text-sm text-[#64748B]">{total} appointments</p>
        </div>
        {canCreate && (
          <Button onClick={() => router.push('/appointments/new')}>
            <Plus className="mr-2 h-4 w-4" />
            New Appointment
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="text"
            placeholder="Search by patient, doctor, or appointment number..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { setPage(1); loadAppointments(); } }}
            className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          className="h-10 rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="checked_in">Checked In</option>
          <option value="waiting">Waiting</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
          <option value="no_show">No Show</option>
          <option value="rescheduled">Rescheduled</option>
        </select>
        <select
          value={doctorFilter}
          onChange={(e) => { setDoctorFilter(e.target.value); setPage(1); }}
          className="h-10 rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <option value="">All doctors</option>
          {doctors.map((doc) => (
            <option key={doc.id} value={doc.id}>{doc.name}</option>
          ))}
        </select>
      </div>

      <div className="flex gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1">
        {TIME_TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => { setTimeTab(tab); setPage(1); }}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              timeTab === tab ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </div>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : appointments.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Calendar className="h-10 w-10" />}
            title="No appointments found"
            description={search || statusFilter || doctorFilter || timeTab !== 'all' ? 'Try adjusting your search or filters.' : 'Schedule your first appointment to get started.'}
            action={canCreate && !search && !statusFilter && !doctorFilter && timeTab === 'all' ? { label: 'New Appointment', onClick: () => router.push('/appointments/new') } : undefined}
          />
        </Card>
      ) : (
        <>
          <div className="space-y-3">
            {appointments.map((appt) => {
              const start = new Date(appt.start_time);
              return (
                <div
                  key={appt.id}
                  onClick={() => router.push(`/appointments/${appt.id}`)}
                  className="cursor-pointer rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-4">
                      <div className="flex flex-col items-center justify-center rounded-xl bg-[#F8FAFC] px-3 py-2 text-center min-w-[70px]">
                        <span className="text-xs text-[#64748B]">{start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                        <span className="text-lg font-bold text-[#0F172A]">{start.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono text-[#64748B]">{appt.appointment_number}</span>
                          <Badge variant={STATUS_VARIANTS[appt.status] ?? 'default'} size="sm">{appt.status.replace('_', ' ')}</Badge>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                          <span className="flex items-center gap-1.5 text-[#0F172A] font-medium">
                            <User className="h-3.5 w-3.5 text-[#64748B]" />
                            {appt.patients.name}
                          </span>
                          <span className="flex items-center gap-1.5 text-[#64748B]">
                            <Stethoscope className="h-3.5 w-3.5" />
                            <span style={{ color: appt.doctors.color || '#2563EB' }}>{appt.doctors.name}</span>
                          </span>
                          <span className="flex items-center gap-1.5 text-[#64748B]">
                            <Clock className="h-3.5 w-3.5" />
                            {appt.services.name}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-sm text-[#64748B]">
                Page {page} of {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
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
