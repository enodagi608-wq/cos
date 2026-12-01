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
import { CardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Stethoscope, Plus, Search, Users, ChevronLeft, ChevronRight } from 'lucide-react';

interface Doctor {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  license_number: string | null;
  specialty_id: string | null;
  color: string;
  status: string;
  max_daily_appointments: number;
  online_booking_enabled: boolean;
  specialties: { name: string } | null;
}

interface ListResponse {
  data: Doctor[];
  total: number;
  page: number;
  page_size: number;
}

const STATUS_TABS = ['all', 'active', 'inactive', 'archived'] as const;
const STATUS_VARIANTS: Record<string, 'success' | 'warning' | 'danger'> = {
  active: 'success',
  inactive: 'warning',
  archived: 'danger',
};

export default function DoctorsPage() {
  const t = useTranslations();
  const router = useRouter();
  const { profile } = useAuth();
  const { can } = usePermissions();

  const [loading, setLoading] = useState(true);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const canCreate = can.manage('doctor');

  const loadDoctors = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      params.set('page', page.toString());
      params.set('page_size', pageSize.toString());
      if (search) params.set('search', search);

      const res = await fetch(`/api/doctors?${params}`);
      const data: ListResponse = await res.json();
      if (!res.ok) throw new Error('Failed to load doctors');
      setDoctors(data.data);
      setTotal(data.total);
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [t, page, pageSize, search, statusFilter]);

  useEffect(() => {
    if (profile?.clinic_id) loadDoctors();
  }, [loadDoctors, profile?.clinic_id]);

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t('nav.doctors')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {total} {t('nav.doctors')?.toLowerCase() || 'doctors'}
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => router.push('/doctors/new')} className="shadow-sm">
            <Plus className="me-2 h-4 w-4" />
            Add Doctor
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            placeholder="Search doctors..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { setPage(1); loadDoctors(); } }}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white ps-10 pe-4 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#0E7A8B] focus:outline-none focus:ring-2 focus:ring-[#0E7A8B]/20 dark:border-slate-800 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500"
          />
        </div>
        <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => { setStatusFilter(tab); setPage(1); }}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                statusFilter === tab
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : doctors.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Stethoscope className="h-10 w-10 text-slate-400 dark:text-slate-500" />}
            title="No doctors found"
            description={search || statusFilter !== 'all' ? 'Try adjusting your search or filters.' : 'Add your first doctor to start scheduling appointments.'}
            action={canCreate && !search && statusFilter === 'all' ? { label: 'Add Doctor', onClick: () => router.push('/doctors/new') } : undefined}
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {doctors.map((doctor) => (
              <div
                key={doctor.id}
                onClick={() => router.push(`/doctors/${doctor.id}`)}
                className="group cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:border-primary-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-primary-700/60"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-sm font-bold text-white shadow-sm"
                      style={{ backgroundColor: doctor.color || '#0E7A8B' }}
                    >
                      {doctor.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900 transition-colors group-hover:text-[#0E7A8B] dark:text-white dark:group-hover:text-[#3FA7B6]">
                        {doctor.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {doctor.specialties?.name ?? 'General'}
                      </p>
                    </div>
                  </div>
                  <Badge variant={STATUS_VARIANTS[doctor.status] ?? 'default'} size="sm">
                    {doctor.status}
                  </Badge>
                </div>
                <div className="mt-4 flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                  <div className="flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                    <span className="tabular-nums">{doctor.max_daily_appointments} patients/day</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="rtl-flip h-4 w-4" />
              </Button>
              <span className="text-sm text-slate-500 tabular-nums dark:text-slate-400">
                Page {page} of {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                <ChevronRight className="rtl-flip h-4 w-4" />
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
