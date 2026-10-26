'use client';

import { useState, useEffect, useRef } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useAuth } from '@/providers/AuthProvider';
import { can } from '@/lib/permissions/roles';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Toast } from '@/components/ui/Toast';
import { Skeleton, CardSkeleton } from '@/components/ui/Skeleton';
import { clinicSettingsSchema } from '@/lib/validators/clinic';
import type { ClinicSettingsInput } from '@/lib/validators/clinic';
import Image from 'next/image';
import { Upload, Building2 } from 'lucide-react';
import { Link } from '@/lib/i18n/config';

export default function SettingsPage() {
  const t = useTranslations();
  const locale = useLocale();
  const { profile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [clinicId, setClinicId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ open: boolean; title: string; description?: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const [form, setForm] = useState<ClinicSettingsInput>({
    name: '',
    email: '',
    phone: '',
    country: '',
    city: '',
    address: '',
    timezone: 'Asia/Beirut',
    currency: 'LBP',
    language: 'ar',
    slot_interval_minutes: 15,
    cancellation_window_minutes: 120,
  });

  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const permission = profile ? can(profile.role) : null;
  const canEdit = permission?.manage('clinic') ?? false;

  useEffect(() => {
    if (!profile) return;
    if (!profile.clinic_id) {
      setLoading(false);
      return;
    }

    setClinicId(profile.clinic_id);

    fetch(`/api/clinics/${profile.clinic_id}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.code === 'NOT_FOUND') return;
        setForm({
          name: data.name ?? '',
          email: data.email ?? '',
          phone: data.phone ?? '',
          country: data.country ?? '',
          city: data.city ?? '',
          address: data.address ?? '',
          timezone: data.timezone ?? 'Asia/Beirut',
          currency: data.currency ?? 'LBP',
          language: data.language ?? 'ar',
          slot_interval_minutes: data.slot_interval_minutes ?? 15,
          cancellation_window_minutes: data.cancellation_window_minutes ?? 120,
        });
        if (data.logo_url) setLogoPreview(data.logo_url);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [profile]);

  const validateField = (field: keyof ClinicSettingsInput, value: string | number | boolean) => {
    const result = clinicSettingsSchema.safeParse({ ...form, [field]: value });
    if (!result.success) {
      const fieldError = result.error.errors.find((e) => e.path[0] === field);
      if (fieldError) {
        setErrors((prev) => ({ ...prev, [field]: fieldError.message }));
        return;
      }
    }
    setErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleChange = (field: keyof ClinicSettingsInput, value: string | number | boolean) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    validateField(field, value);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !clinicId) return;

    if (!['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'].includes(file.type)) {
      setToast({ open: true, title: t('common.error'), description: 'Invalid file type', variant: 'error' });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setToast({ open: true, title: t('common.error'), description: 'File size must not exceed 5MB', variant: 'error' });
      return;
    }

    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch(`/api/clinics/${clinicId}/logo`, { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setLogoPreview(data.logo_url);
      setToast({ open: true, title: 'Logo updated successfully', variant: 'success' });
    } catch {
      setToast({ open: true, title: t('common.error'), description: 'Failed to upload logo', variant: 'error' });
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clinicId) return;

    const parsed = clinicSettingsSchema.safeParse(form);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.errors) {
        fieldErrors[issue.path[0] as string] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/clinics/${clinicId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setToast({ open: true, title: 'Settings saved successfully', variant: 'success' });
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
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (!canEdit) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('nav.settings')}</h1>
        </div>
        <Card className="py-8 text-center">
          <Building2 className="mx-auto mb-3 h-10 w-10 text-slate-400 dark:text-slate-500" />
          <p className="text-sm text-slate-500 dark:text-slate-400">You do not have permission to manage clinic settings.</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('nav.settings')}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Manage your clinic profile and preferences</p>
      </div>

      <Card>
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">{locale === 'ar' ? 'الخصوصية والتحكم بالبيانات' : 'Privacy and data controls'}</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{locale === 'ar' ? 'إدارة وصول الدعم وتصدير بيانات العيادة وطلبات الحذف.' : 'Manage support access, clinic exports, and deletion requests.'}</p>
        <Link href="/settings/privacy" className="mt-3 inline-flex rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
          {locale === 'ar' ? 'فتح إعدادات الخصوصية' : 'Open privacy controls'}
        </Link>
      </Card>

      <Card title="Clinic Logo">
        <div className="flex items-center gap-6">
          <div className="relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/60">
            {logoPreview ? (
              <Image src={logoPreview} alt="Clinic logo" fill className="object-cover" unoptimized />
            ) : (
              <Building2 className="h-10 w-10 text-slate-400 dark:text-slate-500" />
            )}
          </div>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileSelect}
            />
            <Button
              variant="secondary"
              type="button"
              loading={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="ml-2 h-4 w-4" />
              Upload Logo
            </Button>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">JPEG, PNG, GIF, WebP, SVG. Max 5MB.</p>
          </div>
        </div>
      </Card>

      <Card title="General Information">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Input
              label="Clinic Name"
              value={form.name}
              onChange={(e) => handleChange('name', e.target.value)}
              error={errors.name}
              required
            />
            <Input
              label="Email"
              type="email"
              value={form.email ?? ''}
              onChange={(e) => handleChange('email', e.target.value)}
              error={errors.email}
            />
            <Input
              label="Phone"
              type="tel"
              value={form.phone ?? ''}
              onChange={(e) => handleChange('phone', e.target.value)}
              error={errors.phone}
            />
            <Input
              label="Country"
              value={form.country ?? ''}
              onChange={(e) => handleChange('country', e.target.value)}
              error={errors.country}
            />
            <Input
              label="City"
              value={form.city ?? ''}
              onChange={(e) => handleChange('city', e.target.value)}
              error={errors.city}
            />
            <Input
              label="Timezone"
              value={form.timezone}
              onChange={(e) => handleChange('timezone', e.target.value)}
              error={errors.timezone}
              required
            />
            <Input
              label="Currency"
              value={form.currency}
              onChange={(e) => handleChange('currency', e.target.value)}
              error={errors.currency}
              required
            />
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-900 dark:text-white">Language</label>
              <select
                value={form.language}
                onChange={(e) => handleChange('language', e.target.value)}
                className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
              >
                <option value="ar">العربية</option>
                <option value="en">English</option>
              </select>
              {errors.language && <p className="text-sm text-red-500">{errors.language}</p>}
            </div>
          </div>

          <Input
            label="Address"
            value={form.address ?? ''}
            onChange={(e) => handleChange('address', e.target.value)}
            error={errors.address}
          />

          <div className="grid gap-4 md:grid-cols-2">
            <Input
              label="Slot Interval (minutes)"
              type="number"
              value={form.slot_interval_minutes}
              onChange={(e) => handleChange('slot_interval_minutes', parseInt(e.target.value, 10) || 15)}
              error={errors.slot_interval_minutes}
            />
            <Input
              label="Cancellation Window (minutes)"
              type="number"
              value={form.cancellation_window_minutes}
              onChange={(e) => handleChange('cancellation_window_minutes', parseInt(e.target.value, 10) || 120)}
              error={errors.cancellation_window_minutes}
            />
          </div>

          <div className="flex justify-end border-t border-slate-200 pt-4 dark:border-slate-800">
            <Button type="submit" loading={saving} className="shadow-sm">
              Save Settings
            </Button>
          </div>
        </form>
      </Card>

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
