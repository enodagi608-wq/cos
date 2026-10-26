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
import { Users, Plus, Search, ChevronLeft, ChevronRight } from 'lucide-react';

interface Patient {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  national_id: string | null;
  gender: string | null;
  birth_date: string | null;
  status: string;
  tags: string[] | null;
}

interface ListResponse {
  data: Patient[];
  total: number;
  page: number;
  page_size: number;
}

const STATUS_TABS = ['all', 'active', 'inactive'] as const;
const STATUS_VARIANTS: Record<string, 'success' | 'warning' | 'danger'> = {
  active: 'success',
  inactive: 'warning',
};

export default function PatientsPage() {
  const t = useTranslations();
  const router = useRouter();
  const { profile } = useAuth();
  const { can } = usePermissions();

  const [loading, setLoading] = useState(true);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const canCreate = can.manage('patient') || can.create('patient');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const loadPatients = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      params.set('page', page.toString());
      params.set('page_size', pageSize.toString());
      if (debouncedSearch) params.set('q', debouncedSearch);

      const res = await fetch(`/api/patients?${params}`);
      const data: ListResponse = await res.json();
      if (!res.ok) throw new Error('Failed to load patients');
      setPatients(data.data);
      setTotal(data.total);
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, statusFilter, debouncedSearch, t]);

  useEffect(() => {
    if (profile?.clinic_id) loadPatients();
  }, [loadPatients, profile?.clinic_id]);

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t('nav.patients') || 'Patients'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {total} {t('nav.patients')?.toLowerCase() || 'patients'}
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => router.push('/patients/new')} className="shadow-sm">
            <Plus className="mr-2 h-4 w-4" />
            Add Patient
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            placeholder="Search by name, phone, email, or national ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500"
          />
        </div>
        <div className="flex gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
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
        <TableSkeleton rows={5} />
      ) : patients.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Users className="h-10 w-10 text-slate-400 dark:text-slate-500" />}
            title="No patients found"
            description={search || statusFilter !== 'all' ? 'Try adjusting your search or filters.' : 'Add your first patient to start managing their care.'}
            action={canCreate && !search && statusFilter === 'all' ? { label: 'Add Patient', onClick: () => router.push('/patients/new') } : undefined}
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {patients.map((patient) => (
              <div
                key={patient.id}
                onClick={() => router.push(`/patients/${patient.id}`)}
                className="group cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:border-primary-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-primary-700/60"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-600 to-indigo-600 text-sm font-bold text-white shadow-sm">
                      {patient.name?.charAt(0)?.toUpperCase() ?? '?'}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900 transition-colors group-hover:text-primary-600 dark:text-white dark:group-hover:text-primary-400">
                        {patient.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {patient.gender && patient.gender !== 'unspecified' ? patient.gender : ''}
                        {patient.gender && patient.gender !== 'unspecified' && patient.birth_date ? ' · ' : ''}
                        {patient.birth_date ? `${calculateAge(patient.birth_date)} yrs` : ''}
                      </p>
                    </div>
                  </div>
                  <Badge variant={STATUS_VARIANTS[patient.status] ?? 'default'} size="sm">
                    {patient.status}
                  </Badge>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  {patient.phone && <span className="font-mono text-xs">{patient.phone}</span>}
                  {patient.tags && patient.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {patient.tags.slice(0, 3).map((tag, i) => (
                        <Badge key={i} variant="default" size="sm">{tag}</Badge>
                      ))}
                      {patient.tags.length > 3 && (
                        <span className="text-xs text-slate-500 dark:text-slate-400">+{patient.tags.length - 3}</span>
                      )}
                    </div>
                  )}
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
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-sm text-slate-500 dark:text-slate-400">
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

function calculateAge(birthDate: string): number {
  const birth = new Date(birthDate);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age;
}
