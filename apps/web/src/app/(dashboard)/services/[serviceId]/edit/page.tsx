'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { usePermissions } from '@/lib/permissions/usePermissions';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Toast } from '@/components/ui/Toast';
import { Skeleton, CardSkeleton } from '@/components/ui/Skeleton';
import { serviceSchema, type ServiceInput } from '@/lib/validators/service';
import { Stethoscope, ArrowLeft } from 'lucide-react';

interface Category {
  id: string;
  name: string;
  name_ar: string;
}

export default function EditServicePage() {
  const t = useTranslations();
  const params = useParams();
  const router = useRouter();
  const { profile } = useAuth();
  const { can } = usePermissions();
  const serviceId = params.serviceId as string;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [categories, setCategories] = useState<Category[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; title: string; description?: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const [form, setForm] = useState<ServiceInput>({
    name: '',
    name_ar: '',
    description: '',
    duration_minutes: 30,
    preparation_minutes: 0,
    cleaning_minutes: 0,
    before_buffer_minutes: 0,
    after_buffer_minutes: 0,
    price: 0,
    tax_percent: 0,
    color: '#0E7A8B',
    category_id: null,
    is_active: true,
    booking_visibility: 'visible',
    required_documents: '',
    requires_consent: false,
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  const canEdit = can.manage('service');

  useEffect(() => {
    if (!profile?.clinic_id || !serviceId) return;
    const load = async () => {
      setLoading(true);
      try {
        const [svcRes, catRes] = await Promise.all([
          fetch(`/api/services/${serviceId}`),
          fetch('/api/services/categories'),
        ]);

        if (!svcRes.ok) {
          if (svcRes.status === 404) setNotFound(true);
          throw new Error('Failed to load service');
        }

        const svcData = await svcRes.json();
        setForm({
          name: svcData.name ?? '',
          name_ar: svcData.name_ar ?? '',
          description: svcData.description ?? '',
          duration_minutes: svcData.duration_minutes ?? 30,
          preparation_minutes: svcData.preparation_minutes ?? 0,
          cleaning_minutes: svcData.cleaning_minutes ?? 0,
          before_buffer_minutes: svcData.before_buffer_minutes ?? 0,
          after_buffer_minutes: svcData.after_buffer_minutes ?? 0,
          price: svcData.price ?? 0,
          tax_percent: svcData.tax_percent ?? 0,
          color: svcData.color ?? '#0E7A8B',
          category_id: svcData.category_id ?? null,
          is_active: svcData.is_active ?? true,
          booking_visibility: svcData.booking_visibility ?? 'visible',
          required_documents: svcData.required_documents ?? '',
          requires_consent: svcData.requires_consent ?? false,
        });

        if (catRes.ok) {
          const catData = await catRes.json();
          if (Array.isArray(catData)) setCategories(catData);
        }
      } catch {
        setToast({ open: true, title: t('common.error'), variant: 'error' });
      } finally {
        setLoadingCategories(false);
        setLoading(false);
      }
    };
    load();
  }, [serviceId, profile, t]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="space-y-6">
        <Button variant="ghost" onClick={() => router.push('/services')}>
          <ArrowLeft className="rtl-flip me-2 h-4 w-4" />
          Back to Services
        </Button>
        <Card className="py-12 text-center">
          <Stethoscope className="mx-auto mb-3 h-12 w-12 text-slate-400 dark:text-slate-500" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Service not found</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">The service you are trying to edit does not exist or has been removed.</p>
        </Card>
      </div>
    );
  }

  if (!canEdit) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Edit Service</h1>
        <Card className="py-8 text-center">
          <Stethoscope className="mx-auto mb-3 h-10 w-10 text-slate-400 dark:text-slate-500" />
          <p className="text-sm text-slate-500 dark:text-slate-400">You do not have permission to edit services.</p>
        </Card>
      </div>
    );
  }

  const validateField = (field: keyof ServiceInput, value: string | number | boolean | null) => {
    const result = serviceSchema.safeParse({ ...form, [field]: value });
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

  const handleChange = (field: keyof ServiceInput, value: string | number | boolean | null) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    validateField(field, value);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const parsed = serviceSchema.safeParse(form);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.errors) {
        fieldErrors[issue.path[0] as string] = issue.message;
      }
      setErrors(fieldErrors);
      setToast({ open: true, title: 'Validation failed', variant: 'error' });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/services/${serviceId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message);
      }

      setToast({ open: true, title: 'Service updated successfully', variant: 'success' });
      setTimeout(() => router.push('/services'), 500);
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="rtl-flip h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Edit Service</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Update service details</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card title="Basic Information">
          <div className="grid gap-4 md:grid-cols-2">
            <Input
              label="Name (English)"
              value={form.name}
              onChange={(e) => handleChange('name', e.target.value)}
              error={errors.name}
              required
            />
            <Input
              label="Name (العربية)"
              value={form.name_ar}
              onChange={(e) => handleChange('name_ar', e.target.value)}
              error={errors.name_ar}
              required
            />
          </div>
          <div className="mt-4 space-y-1.5">
            <label className="text-sm font-medium text-slate-900 dark:text-slate-100">Description</label>
            <textarea
              value={form.description ?? ''}
              onChange={(e) => handleChange('description', e.target.value)}
              rows={3}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus-visible:ring-[#3FA7B6]"
            />
            {errors.description && <p className="text-sm text-red-500">{errors.description}</p>}
          </div>
        </Card>

        <Card title="Duration & Timing">
          <div className="grid gap-4 md:grid-cols-5">
            <Input
              label="Duration (min)"
              type="number"
              value={form.duration_minutes}
              onChange={(e) => handleChange('duration_minutes', parseInt(e.target.value, 10) || 1)}
              error={errors.duration_minutes}
              required
            />
            <Input
              label="Preparation"
              type="number"
              value={form.preparation_minutes}
              onChange={(e) => handleChange('preparation_minutes', parseInt(e.target.value, 10) || 0)}
              error={errors.preparation_minutes}
            />
            <Input
              label="Cleaning"
              type="number"
              value={form.cleaning_minutes}
              onChange={(e) => handleChange('cleaning_minutes', parseInt(e.target.value, 10) || 0)}
              error={errors.cleaning_minutes}
            />
            <Input
              label="Before Buffer"
              type="number"
              value={form.before_buffer_minutes}
              onChange={(e) => handleChange('before_buffer_minutes', parseInt(e.target.value, 10) || 0)}
              error={errors.before_buffer_minutes}
            />
            <Input
              label="After Buffer"
              type="number"
              value={form.after_buffer_minutes}
              onChange={(e) => handleChange('after_buffer_minutes', parseInt(e.target.value, 10) || 0)}
              error={errors.after_buffer_minutes}
            />
          </div>
        </Card>

        <Card title="Pricing">
          <div className="grid gap-4 md:grid-cols-2">
            <Input
              label="Price"
              type="number"
              step="0.01"
              value={form.price}
              onChange={(e) => handleChange('price', parseFloat(e.target.value) || 0)}
              error={errors.price}
              required
            />
            <Input
              label="Tax %"
              type="number"
              step="0.01"
              value={form.tax_percent}
              onChange={(e) => handleChange('tax_percent', parseFloat(e.target.value) || 0)}
              error={errors.tax_percent}
            />
          </div>
        </Card>

        <Card title="Category & Display">
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-900 dark:text-slate-100">Category</label>
                {loadingCategories ? (
                  <Skeleton className="h-10 w-full" />
                ) : (
                  <select
                    value={form.category_id ?? ''}
                    onChange={(e) => handleChange('category_id', e.target.value || null)}
                    className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus-visible:ring-[#3FA7B6]"
                  >
                    <option value="">No category</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>{cat.name} / {cat.name_ar}</option>
                    ))}
                  </select>
                )}
              </div>
              <Input
                label="Color"
                type="color"
                value={form.color}
                onChange={(e) => handleChange('color', e.target.value)}
                className="h-10"
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-900 dark:text-slate-100">Booking Visibility</label>
                <select
                  value={form.booking_visibility}
                  onChange={(e) => handleChange('booking_visibility', e.target.value)}
                  className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus-visible:ring-[#3FA7B6]"
                >
                  <option value="visible">Visible</option>
                  <option value="hidden">Hidden</option>
                </select>
              </div>
              <label className="flex cursor-pointer items-center gap-2 pt-2 md:pt-6">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => handleChange('is_active', e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#0E7A8B] accent-[#0E7A8B] dark:border-slate-600"
                />
                <span className="text-sm text-slate-900 dark:text-slate-100">Active</span>
              </label>
            </div>
          </div>
        </Card>

        <Card title="Additional">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-900 dark:text-slate-100">Required Documents</label>
              <textarea
                value={form.required_documents ?? ''}
                onChange={(e) => handleChange('required_documents', e.target.value)}
                rows={2}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus-visible:ring-[#3FA7B6]"
                placeholder="List required documents, one per line"
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={form.requires_consent}
                onChange={(e) => handleChange('requires_consent', e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#0E7A8B] accent-[#0E7A8B] dark:border-slate-600"
              />
              <span className="text-sm text-slate-900 dark:text-slate-100">Requires patient consent</span>
            </label>
          </div>
        </Card>

        <div className="flex justify-end gap-3">
          <Button variant="secondary" type="button" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Save Changes
          </Button>
        </div>
      </form>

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
