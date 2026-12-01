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
import {
  LEBANON_AREAS,
  LEBANON_COUNTRY_NAME,
  LEBANON_GOVERNORATES,
  LEBANON_TIMEZONE,
  findLebanonArea,
  isWithinLebanonBounds,
} from '@/lib/lebanon/areas';
import { LebanonClinicsMap } from '@/components/maps/LebanonClinicsMap';
import Image from 'next/image';
import { Upload, Building2, Clock, CalendarOff, MessageSquareText, ShieldCheck, ArrowRight, LocateFixed, MapPin } from 'lucide-react';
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
    country: LEBANON_COUNTRY_NAME,
    governorate: 'beirut',
    area: 'Hamra',
    city: 'Hamra',
    address: '',
    map_lat: 33.8966,
    map_lng: 35.4823,
    timezone: LEBANON_TIMEZONE,
    currency: 'USD',
    language: 'ar',
    slot_interval_minutes: 15,
    cancellation_window_minutes: 120,
  });
  const [locatingGps, setLocatingGps] = useState(false);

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
          country: LEBANON_COUNTRY_NAME,
          governorate: data.governorate ?? 'beirut',
          area: data.area ?? data.city ?? '',
          city: data.city ?? data.area ?? '',
          address: data.address ?? '',
          map_lat: typeof data.map_lat === 'number' ? data.map_lat : findLebanonArea(data.area ?? data.city)?.lat ?? null,
          map_lng: typeof data.map_lng === 'number' ? data.map_lng : findLebanonArea(data.area ?? data.city)?.lng ?? null,
          timezone: LEBANON_TIMEZONE,
          currency: data.currency === 'LBP' ? 'LBP' : 'USD',
          language: data.language ?? 'ar',
          slot_interval_minutes: data.slot_interval_minutes ?? 15,
          cancellation_window_minutes: data.cancellation_window_minutes ?? 120,
        });
        if (data.logo_url) setLogoPreview(data.logo_url);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [profile]);

  const validateField = (field: keyof ClinicSettingsInput, value: string | number | boolean | null) => {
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

  const handleChange = (field: keyof ClinicSettingsInput, value: string | number | boolean | null) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    validateField(field, value);
  };

  const handleDetectClinicGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setToast({
        open: true,
        title: locale === 'ar' ? 'تحديد الموقع غير مدعوم في المتصفح' : 'Geolocation is not supported in this browser',
        variant: 'error',
      });
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 1_000_000) / 1_000_000;
        const lng = Math.round(pos.coords.longitude * 1_000_000) / 1_000_000;
        setLocatingGps(false);
        if (!isWithinLebanonBounds(lat, lng)) {
          setToast({
            open: true,
            title: locale === 'ar' ? 'الإحداثيات خارج لبنان' : 'Detected coordinates are outside Lebanon',
            description: locale === 'ar' ? 'تعمل المنصة حصرياً ضمن الحدود اللبنانية.' : 'COS clinic coordinates must be inside Lebanon (33.04–34.72° N, 35.05–36.68° E).',
            variant: 'error',
          });
          return;
        }
        setForm((prev) => ({ ...prev, map_lat: lat, map_lng: lng }));
        setErrors((prev) => {
          const next = { ...prev };
          delete next.map_lat;
          delete next.map_lng;
          return next;
        });
      },
      () => {
        setLocatingGps(false);
        setToast({
          open: true,
          title: locale === 'ar' ? 'تعذّر تحديد الموقع' : 'Unable to detect current GPS location',
          variant: 'error',
        });
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !clinicId) return;

    if (!['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type)) {
      setToast({ open: true, title: t('common.error'), description: 'Invalid file type. Allowed: JPEG, PNG, GIF, WebP', variant: 'error' });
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

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            href: '/settings/working-hours',
            icon: Clock,
            title: locale === 'ar' ? 'ساعات العمل' : 'Working Hours',
            desc: locale === 'ar' ? 'أيام وساعات الدوام في العيادة' : 'Clinic operating schedule & shifts',
          },
          {
            href: '/settings/holidays',
            icon: CalendarOff,
            title: locale === 'ar' ? 'العطلات والإجازات' : 'Holidays & Closures',
            desc: locale === 'ar' ? 'إغلاق العيادة وأيام العطل الرسمية' : 'Manage holiday closures & off days',
          },
          {
            href: '/settings/communication',
            icon: MessageSquareText,
            title: locale === 'ar' ? 'التواصل والرسائل' : 'Communication & SMS',
            desc: locale === 'ar' ? 'التذكيرات، Twilio SMS وواتساب' : 'Reminders, Twilio SMS & WhatsApp',
          },
          {
            href: '/settings/privacy',
            icon: ShieldCheck,
            title: locale === 'ar' ? 'الخصوصية والبيانات' : 'Privacy & Data',
            desc: locale === 'ar' ? 'تصدير البيانات وطلبات الحذف' : 'Support access, exports & deletion',
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="group rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-all hover:border-[#0E7A8B]/50 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0E7A8B]/10 text-[#0E7A8B] dark:bg-[#0E7A8B]/20 dark:text-[#3FA7B6]">
                  <Icon className="h-4 w-4" />
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">{item.title}</p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{item.desc}</p>
            </Link>
          );
        })}
      </div>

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
              accept="image/jpeg,image/png,image/gif,image/webp"
              className="hidden"
              onChange={handleFileSelect}
            />
            <Button
              variant="secondary"
              type="button"
              loading={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="me-2 h-4 w-4" />
              Upload Logo
            </Button>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">JPEG, PNG, GIF, WebP. Max 5MB.</p>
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
              value={LEBANON_COUNTRY_NAME}
              disabled
              readOnly
              error={errors.country}
            />
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-900 dark:text-white">
                {locale === 'ar' ? 'المحافظة' : 'Governorate'}
              </label>
              <select
                value={form.governorate ?? ''}
                onChange={(e) => {
                  const govId = e.target.value;
                  handleChange('governorate', govId);
                  const first = LEBANON_AREAS.find((a) => a.governorateId === govId);
                  if (first) {
                    handleChange('area', first.nameEn);
                    handleChange('city', first.nameEn);
                  }
                }}
                className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
              >
                <option value="">{locale === 'ar' ? 'اختر المحافظة' : 'Select governorate'}</option>
                {LEBANON_GOVERNORATES.map((g) => (
                  <option key={g.id} value={g.id}>
                    {locale === 'ar' ? g.nameAr : g.nameEn}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-900 dark:text-white">
                {locale === 'ar' ? 'المنطقة' : 'Area'}
              </label>
              <select
                value={form.area ?? ''}
                onChange={(e) => {
                  handleChange('area', e.target.value);
                  if (!form.city || form.city === form.area) {
                    handleChange('city', e.target.value);
                  }
                }}
                className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
              >
                <option value="">{locale === 'ar' ? 'اختر المنطقة' : 'Select area'}</option>
                {LEBANON_AREAS.filter((a) => !form.governorate || a.governorateId === form.governorate).map((a) => (
                  <option key={a.id} value={a.nameEn}>
                    {locale === 'ar' ? a.nameAr : a.nameEn}
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="City / Town"
              value={form.city ?? ''}
              onChange={(e) => handleChange('city', e.target.value)}
              error={errors.city}
            />
            <Input
              label="Timezone"
              value={LEBANON_TIMEZONE}
              disabled
              readOnly
              error={errors.timezone}
            />
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-900 dark:text-white">Currency</label>
              <select
                value={form.currency}
                onChange={(e) => handleChange('currency', e.target.value)}
                className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
              >
                <option value="USD">USD ($)</option>
                <option value="LBP">LBP (ل.ل)</option>
              </select>
              {errors.currency && <p className="text-sm text-red-500">{errors.currency}</p>}
            </div>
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

          {/* Clinic GPS Coordinates (Lebanon Only) */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                  <MapPin className="h-4 w-4 text-[#0E7A8B] dark:text-[#3FA7B6]" />
                  {locale === 'ar' ? 'إحداثيات GPS للعيادة (لبنان فقط)' : 'Clinic GPS Coordinates (Lebanon Only)'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {locale === 'ar'
                    ? 'حدد خط العرض والطول ليظهر موقع العيادة الدقيق للمرضى في نتائج البحث والخرائط.'
                    : 'Set exact latitude & longitude so patients see your clinic pin and distance in public search results.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const matched = findLebanonArea(form.area || form.city);
                    if (matched) {
                      setForm((prev) => ({ ...prev, map_lat: matched.lat, map_lng: matched.lng }));
                      setErrors((prev) => {
                        const next = { ...prev };
                        delete next.map_lat;
                        delete next.map_lng;
                        return next;
                      });
                    }
                  }}
                >
                  {locale === 'ar' ? 'استخدام مركز المنطقة' : 'Use Area Center'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={locatingGps}
                  onClick={handleDetectClinicGps}
                >
                  <LocateFixed className="me-1.5 h-3.5 w-3.5" />
                  {locale === 'ar' ? 'تحديد موقعي الآن' : 'Detect Current GPS'}
                </Button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="clinic-map-lat"
                label={locale === 'ar' ? 'خط العرض (Latitude °N)' : 'Latitude (°N, 33.04–34.72)'}
                type="number"
                step="0.000001"
                min={33.04}
                max={34.72}
                placeholder="33.896600"
                value={form.map_lat ?? ''}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  handleChange('map_lat', raw === '' ? null : Number(raw));
                }}
                error={errors.map_lat}
              />
              <Input
                id="clinic-map-lng"
                label={locale === 'ar' ? 'خط الطول (Longitude °E)' : 'Longitude (°E, 35.05–36.68)'}
                type="number"
                step="0.000001"
                min={35.05}
                max={36.68}
                placeholder="35.482300"
                value={form.map_lng ?? ''}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  handleChange('map_lng', raw === '' ? null : Number(raw));
                }}
                error={errors.map_lng}
              />
            </div>

            <LebanonClinicsMap
              pickMode
              heightClassName="h-[280px] sm:h-[320px]"
              clinics={
                typeof form.map_lat === 'number' && typeof form.map_lng === 'number'
                  ? [
                      {
                        id: clinicId ?? 'current',
                        name: form.name || 'Clinic',
                        area: form.area ?? null,
                        city: form.city ?? null,
                        address: form.address ?? null,
                        lat: form.map_lat,
                        lng: form.map_lng,
                        isCurrentClinic: true,
                      },
                    ]
                  : []
              }
              onPickCoordinates={({ lat, lng }) => {
                setForm((prev) => ({ ...prev, map_lat: lat, map_lng: lng }));
                setErrors((prev) => {
                  const next = { ...prev };
                  delete next.map_lat;
                  delete next.map_lng;
                  return next;
                });
              }}
            />
          </div>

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
