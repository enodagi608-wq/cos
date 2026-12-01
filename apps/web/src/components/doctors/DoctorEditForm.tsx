'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

import { Toast } from '@/components/ui/Toast';
import { Stethoscope, Plus, ArrowLeft } from 'lucide-react';

interface DoctorEditFormProps {
  doctor: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    license_number: string | null;
    specialty_id: string | null;
    biography: string | null;
    color: string;
    status: string;
    max_daily_appointments: number;
    online_booking_enabled: boolean;
    before_buffer_minutes: number;
    after_buffer_minutes: number;
    booking_visibility: string;
    notes: string | null;
  };
}

export default function DoctorEditForm({ doctor }: DoctorEditFormProps) {
  const t = useTranslations();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const [form, setForm] = useState({
    name: doctor.name,
    email: doctor.email ?? '',
    phone: doctor.phone ?? '',
    license_number: doctor.license_number ?? '',
    biography: doctor.biography ?? '',
    color: doctor.color ?? '#0E7A8B',
    status: doctor.status,
    max_daily_appointments: doctor.max_daily_appointments,
    before_buffer_minutes: doctor.before_buffer_minutes,
    after_buffer_minutes: doctor.after_buffer_minutes,
    booking_visibility: doctor.booking_visibility,
    online_booking_enabled: doctor.online_booking_enabled,
    notes: doctor.notes ?? '',
  });

  useEffect(() => {
    setForm({
      name: doctor.name,
      email: doctor.email ?? '',
      phone: doctor.phone ?? '',
      license_number: doctor.license_number ?? '',
      biography: doctor.biography ?? '',
      color: doctor.color ?? '#0E7A8B',
      status: doctor.status,
      max_daily_appointments: doctor.max_daily_appointments,
      before_buffer_minutes: doctor.before_buffer_minutes,
      after_buffer_minutes: doctor.after_buffer_minutes,
      booking_visibility: doctor.booking_visibility,
      online_booking_enabled: doctor.online_booking_enabled,
      notes: doctor.notes ?? '',
    });
  }, [doctor]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch(`/api/doctors/${doctor.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast({ open: true, title: json.message ?? t('common.error'), variant: 'error' });
        setLoading(false);
        return;
      }
      setToast({ open: true, title: t('doctors.updated'), variant: 'success' });
      router.push(`/doctors/${doctor.id}`);
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
      setLoading(false);
    }
  };

  const STATUS_OPTIONS = ['active', 'inactive', 'archived'] as const;
  const VISIBILITY_OPTIONS = ['visible', 'hidden', 'by_invitation'] as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('doctors.editDoctor')}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('doctors.editDoctorDescription')}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => router.push(`/doctors/${doctor.id}`)}>
            <ArrowLeft className="me-2 h-4 w-4 rtl-flip" /> {t('common.back')}
          </Button>
        </div>
      </div>

      <Card className="p-6">
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('doctors.name')} <span className="text-red-500">*</span></label>
              <Input id="name" required value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('doctors.email')}</label>
              <Input id="email" type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('doctors.phone')}</label>
              <Input id="phone" type="tel" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('doctors.licenseNumber')}</label>
              <Input id="license_number" value={form.license_number} onChange={e => setForm(f => ({ ...f, license_number: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('doctors.color')}</label>
              <Input id="color" type="color" value={form.color} onChange={e => setForm(f => ({ ...f, color: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('doctors.status')}</label>
              <div className="flex gap-2">
                {STATUS_OPTIONS.map(s => (
                  <label key={s} className="flex items-center gap-1.5 cursor-pointer text-sm">
                    <input
                      type="radio"
                      name="status"
                      value={s}
                      checked={form.status === s}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, status: e.target.value as typeof form.status }))}
                      className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500 dark:border-slate-600 dark:focus:ring-primary-500"
                    />
                    {s.charAt(0).toUpperCase() + s.slice(1)}
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('doctors.biography')}</label>
            <textarea id="biography" rows={4} className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500" value={form.biography} onChange={e => setForm(f => ({ ...f, biography: e.target.value }))} />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('doctors.maxDailyAppointments')}</label>
              <Input id="max_daily_appointments" type="number" min={1} max={200} value={form.max_daily_appointments} onChange={e => setForm(f => ({ ...f, max_daily_appointments: parseInt(e.target.value) || 30 }))} />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('doctors.beforeBuffer')}</label>
              <Input id="before_buffer_minutes" type="number" min={0} max={120} value={form.before_buffer_minutes} onChange={e => setForm(f => ({ ...f, before_buffer_minutes: parseInt(e.target.value) || 5 }))} />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('doctors.afterBuffer')}</label>
              <Input id="after_buffer_minutes" type="number" min={0} max={120} value={form.after_buffer_minutes} onChange={e => setForm(f => ({ ...f, after_buffer_minutes: parseInt(e.target.value) || 5 }))} />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('doctors.bookingVisibility')}</label>
            <div className="flex gap-2">
              {VISIBILITY_OPTIONS.map(v => (
                <label key={v} className="flex items-center gap-1.5 cursor-pointer text-sm">
                  <input
                    type="radio"
                    name="booking_visibility"
                    value={v}
                    checked={form.booking_visibility === v}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, booking_visibility: e.target.value as typeof form.booking_visibility }))}
                    className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500 dark:border-slate-600 dark:focus:ring-primary-500"
                  />
                  {v.charAt(0).toUpperCase() + v.slice(1)}
                </label>
              ))}
            </div>
          </div>

          <div className="flex items-start gap-3 mb-2">
            <input
              id="online_booking_enabled"
              type="checkbox"
              checked={form.online_booking_enabled}
              onChange={e => setForm(f => ({ ...f, online_booking_enabled: e.target.checked }))}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500 dark:border-slate-600 dark:focus:ring-primary-500"
            />
            <label htmlFor="online_booking_enabled" className="text-sm text-slate-600 dark:text-slate-400 cursor-pointer">
              {t('doctors.onlineBookingEnabled')}
            </label>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('doctors.notes')}</label>
            <textarea id="notes" rows={3} className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={() => router.push(`/doctors/${doctor.id}`)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={loading} className="shadow-sm">
              {loading ? <Stethoscope className="me-2 h-4 w-4 animate-spin" /> : <Plus className="me-2 h-4 w-4" />}{t('doctors.saveChanges')}
            </Button>
          </div>
        </form>
      </Card>

      <Toast
        open={toast.open}
        onOpenChange={(open) => setToast({ ...toast, open })}
        title={toast.title}
        variant={toast.variant}
      />
    </div>
  );
}
