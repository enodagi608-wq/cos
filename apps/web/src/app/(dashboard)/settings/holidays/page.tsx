'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/providers/AuthProvider';
import { can } from '@/lib/permissions/roles';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { Toast } from '@/components/ui/Toast';
import { Badge } from '@/components/ui/Badge';
import { Skeleton, TableSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { holidaySchema } from '@/lib/validators/clinic';
import { CalendarDays, Plus, Trash2 } from 'lucide-react';

interface Holiday {
  id: string;
  name: string;
  date: string;
  is_recurring: boolean;
}

export default function HolidaysPage() {
  const t = useTranslations();
  const { profile } = useAuth();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [clinicId, setClinicId] = useState<string | null>(null);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [toast, setToast] = useState<{ open: boolean; title: string; description?: string; variant?: 'success' | 'error' | 'info' }>({ open: false, title: '' });

  const [newHoliday, setNewHoliday] = useState({ name: '', date: '', is_recurring: false });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const permission = profile ? can(profile.role) : null;
  const canEdit = permission?.manage('clinic') ?? false;

  useEffect(() => {
    if (!profile?.clinic_id) {
      setLoading(false);
      return;
    }

    setClinicId(profile.clinic_id);

    const loadHolidays = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/clinics/${profile.clinic_id}/holidays`);
        const data = await res.json();
        if (Array.isArray(data)) setHolidays(data);
      } catch {
        setToast({ open: true, title: 'Failed to load holidays', variant: 'error' });
      } finally {
        setLoading(false);
      }
    };

    loadHolidays();
  }, [profile]);

  const handleAdd = async () => {
    if (!clinicId) return;

    const parsed = holidaySchema.safeParse(newHoliday);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.errors) {
        fieldErrors[issue.path[0] as string] = issue.message;
      }
      setFormErrors(fieldErrors);
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/clinics/${clinicId}/holidays`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);

      setHolidays((prev) => [...prev, data].sort((a, b) => a.date.localeCompare(b.date)));
      setModalOpen(false);
      setNewHoliday({ name: '', date: '', is_recurring: false });
      setFormErrors({});
      setToast({ open: true, title: 'Holiday added successfully', variant: 'success' });
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (holidayId: string) => {
    if (!clinicId) return;

    setSaving(true);
    try {
      const res = await fetch(`/api/clinics/${clinicId}/holidays?id=${holidayId}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);

      setHolidays((prev) => prev.filter((h) => h.id !== holidayId));
      setDeleteConfirm(null);
      setToast({ open: true, title: 'Holiday deleted successfully', variant: 'success' });
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <Skeleton className="h-8 w-48" />
          <Skeleton className="mt-1 h-4 w-64" />
        </div>
        <TableSkeleton rows={4} />
      </div>
    );
  }

  if (!canEdit) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Holidays</h1>
        </div>
        <Card className="py-8 text-center">
          <CalendarDays className="mx-auto mb-3 h-10 w-10 text-slate-400 dark:text-slate-500" />
          <p className="text-sm text-slate-500 dark:text-slate-400">You do not have permission to manage holidays.</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Holidays</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Manage clinic holidays and closures</p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="me-2 h-4 w-4" />
          Add Holiday
        </Button>
      </div>

      {holidays.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CalendarDays className="h-10 w-10 text-slate-400 dark:text-slate-500" />}
            title="No holidays configured"
            description="Add clinic holidays to block appointments on specific dates."
            action={{ label: 'Add Holiday', onClick: () => setModalOpen(true) }}
          />
        </Card>
      ) : (
        <div className="space-y-2">
          {holidays.map((holiday) => (
            <div
              key={holiday.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800">
                  <CalendarDays className="h-5 w-5 text-slate-500 dark:text-slate-400" />
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{holiday.name}</p>
                  <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">{holiday.date}</p>
                </div>
                {holiday.is_recurring && (
                  <Badge variant="purple" size="sm">Recurring yearly</Badge>
                )}
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setDeleteConfirm(holiday.id)}
              >
                <Trash2 className="h-4 w-4 text-red-500" />
              </Button>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open);
          if (!open) {
            setNewHoliday({ name: '', date: '', is_recurring: false });
            setFormErrors({});
          }
        }}
        title="Add Holiday"
        description="Add a date when the clinic will be closed."
      >
        <div className="space-y-4">
          <Input
            label="Holiday Name"
            value={newHoliday.name}
            onChange={(e) => {
              setNewHoliday((prev) => ({ ...prev, name: e.target.value }));
              setFormErrors((prev) => ({ ...prev, name: '' }));
            }}
            placeholder="e.g. Independence Day"
            error={formErrors.name}
          />
          <Input
            label="Date"
            type="date"
            value={newHoliday.date}
            onChange={(e) => {
              setNewHoliday((prev) => ({ ...prev, date: e.target.value }));
              setFormErrors((prev) => ({ ...prev, date: '' }));
            }}
            error={formErrors.date}
          />
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={newHoliday.is_recurring}
              onChange={(e) => setNewHoliday((prev) => ({ ...prev, is_recurring: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-[#0E7A8B] accent-[#0E7A8B] dark:border-slate-600"
            />
            <span className="text-sm text-slate-900 dark:text-slate-100">Recurring yearly</span>
          </label>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" type="button" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleAdd} loading={saving}>
              Add Holiday
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!deleteConfirm}
        onOpenChange={(open) => { if (!open) setDeleteConfirm(null); }}
        title="Delete Holiday"
        description="Are you sure you want to delete this holiday? This action cannot be undone."
      >
        <div className="flex justify-end gap-3">
          <Button variant="secondary" type="button" onClick={() => setDeleteConfirm(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={() => deleteConfirm && handleDelete(deleteConfirm)}
            loading={saving}
          >
            Delete
          </Button>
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
