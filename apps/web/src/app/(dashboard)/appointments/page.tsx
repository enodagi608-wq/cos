'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { usePermissions } from '@/lib/permissions/usePermissions';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Toast } from '@/components/ui/Toast';
import { AppointmentListSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  Calendar,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  Clock,
  User,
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
  'draft', 'pending', 'confirmed', 'checked_in', 'waiting',
  'in_progress', 'completed', 'cancelled', 'no_show', 'rescheduled',
];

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
  const [timeTab, setTimeTab] = useState<string>('today');
  const [showFilters, setShowFilters] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const canCreate = can.manage('appointment') || can.create('patient');

  useEffect(() => {
    if (!profile?.clinic_id) return;
    fetch('/api/doctors?page_size=500')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.data))
          setDoctors(d.data.map((doc: { id: string; name: string }) => ({ id: doc.id, name: doc.name })));
      })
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
  }, [page, pageSize, search, statusFilter, doctorFilter, getDateParams, t]);

  useEffect(() => {
    if (profile?.clinic_id) loadAppointments();
  }, [loadAppointments, profile?.clinic_id]);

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
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">{t('nav.appointments')}</h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            {loading ? '...' : `${total.toLocaleString()} appointments`}
            {timeTab !== 'all' && (
              <span className="ml-1 capitalize text-[#2563EB] font-medium">· {timeTab}</span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={`flex h-9 items-center gap-2 rounded-xl border px-3.5 text-sm font-medium transition-all ${
              showFilters || hasFilters
                ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                : 'border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Filters
            {hasFilters && (
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#2563EB] text-[10px] font-bold text-white">
                {[search, statusFilter, doctorFilter, timeTab !== 'all'].filter(Boolean).length}
              </span>
            )}
          </button>
          {canCreate && (
            <Button
              onClick={() => router.push('/appointments/new')}
              size="md"
              className="gap-2 shadow-sm shadow-blue-500/20"
            >
              <Plus className="h-4 w-4" />
              New Appointment
            </Button>
          )}
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
        <input
          type="text"
          placeholder="Search by patient name, doctor, or appointment number..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { setPage(1); loadAppointments(); }
          }}
          className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-10 text-sm text-[#0F172A] placeholder:text-[#94A3B8] transition-all hover:border-[#CBD5E1] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#475569]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Filters Panel */}
      {showFilters && (
        <div className="flex flex-wrap gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm animate-fade-in">
          {/* Time tabs */}
          <div>
            <p className="mb-1.5 text-xs font-medium text-[#64748B]">Time Range</p>
            <div className="segment-control">
              {TIME_TABS.map((tab) => (
                <button
                  key={tab}
                  onClick={() => { setTimeTab(tab); setPage(1); }}
                  className={`segment-control-item ${timeTab === tab ? 'active' : ''}`}
                >
                  {tab.charAt(0).toUpperCase() + tab.slice(1)}
                </button>
              ))}
            </div>
          </div>

          {/* Status filter */}
          <div>
            <p className="mb-1.5 text-xs font-medium text-[#64748B]">Status</p>
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
              className="form-input h-9 w-44 text-sm"
            >
              <option value="">All statuses</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>{s.replace('_', ' ')}</option>
              ))}
            </select>
          </div>

          {/* Doctor filter */}
          {doctors.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-medium text-[#64748B]">Doctor</p>
              <select
                value={doctorFilter}
                onChange={(e) => { setDoctorFilter(e.target.value); setPage(1); }}
                className="form-input h-9 w-44 text-sm"
              >
                <option value="">All doctors</option>
                {doctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>{doc.name}</option>
                ))}
              </select>
            </div>
          )}

          {hasFilters && (
            <div className="flex items-end">
              <button
                type="button"
                onClick={clearFilters}
                className="flex h-9 items-center gap-1.5 rounded-xl border border-[#E2E8F0] px-3 text-sm font-medium text-[#64748B] hover:border-[#CBD5E1] hover:text-[#DC2626] transition-colors"
              >
                <X className="h-3.5 w-3.5" />
                Clear all
              </button>
            </div>
          )}
        </div>
      )}

      {/* Appointments List */}
      {loading ? (
        <AppointmentListSkeleton count={6} />
      ) : appointments.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-sm">
          <EmptyState
            icon={<Calendar className="h-10 w-10" />}
            title="No appointments found"
            description={
              hasFilters
                ? 'Try adjusting your search or filters.'
                : 'Schedule your first appointment to get started.'
            }
            action={
              canCreate && !hasFilters
                ? {
                    label: 'New Appointment',
                    onClick: () => router.push('/appointments/new'),
                    icon: <Plus className="h-4 w-4" />,
                  }
                : undefined
            }
            secondaryAction={
              hasFilters
                ? { label: 'Clear Filters', onClick: clearFilters, variant: 'secondary' }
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
                  className="card-interactive flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_3px_0_rgba(15,23,42,0.06)] sm:flex-row sm:items-center sm:justify-between"
                >
                  {/* Left: Time block + info */}
                  <div className="flex items-start gap-4">
                    {/* Date/Time tile */}
                    <div className="flex flex-col items-center justify-center rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-center min-w-[72px]">
                      <span className="text-[11px] font-medium text-[#94A3B8]">
                        {start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </span>
                      <span className="mt-0.5 text-lg font-bold leading-none text-[#0F172A]">
                        {start.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })}
                      </span>
                      <span className="mt-0.5 text-[10px] text-[#94A3B8]">{durationMins}min</span>
                    </div>

                    {/* Appointment details */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[11px] text-[#94A3B8]">{appt.appointment_number}</span>
                        <Badge variant={STATUS_VARIANTS[appt.status] ?? 'default'} dot>
                          {appt.status.replace(/_/g, ' ')}
                        </Badge>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                        <span className="flex items-center gap-1.5 text-sm font-semibold text-[#0F172A]">
                          <User className="h-3.5 w-3.5 text-[#94A3B8] shrink-0" />
                          {appt.patients.name}
                        </span>
                        <span className="flex items-center gap-1.5 text-sm">
                          <Stethoscope
                            className="h-3.5 w-3.5 shrink-0"
                            style={{ color: appt.doctors.color || '#2563EB' }}
                          />
                          <span className="text-[#64748B]">{appt.doctors.name}</span>
                        </span>
                        <span className="flex items-center gap-1.5 text-sm text-[#64748B]">
                          <Clock className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
                          {appt.services.name}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right arrow */}
                  <ChevronRight className="hidden h-4 w-4 shrink-0 text-[#CBD5E1] sm:block" />
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between rounded-2xl border border-[#E2E8F0] bg-white px-5 py-3 shadow-sm">
              <span className="text-sm text-[#64748B]">
                Page {page} of {totalPages} · {total} results
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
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
