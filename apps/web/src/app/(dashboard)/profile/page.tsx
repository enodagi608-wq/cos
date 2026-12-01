'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { switchLanguage } from '@/lib/i18n/switchLanguage';
import {
  LEBANON_AREAS,
  LEBANON_COUNTRY_NAME,
  LEBANON_GOVERNORATES,
  findNearestLebanonArea,
  isWithinLebanonBounds,
} from '@/lib/lebanon/areas';
import { writeSavedUserLocation } from '@/lib/lebanon/user-location';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Toast } from '@/components/ui/Toast';
import { Building2, Check, LocateFixed, Loader2, MapPin, User } from 'lucide-react';

export default function ProfilePage() {
  const t = useTranslations();
  const locale = useLocale();
  const isAr = locale === 'ar';
  const router = useRouter();
  const { profile, user, refreshProfile, switchClinic } = useAuth();

  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [phone, setPhone] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<'en' | 'ar'>(
    (profile?.preferred_language as 'en' | 'ar') ?? (locale === 'ar' ? 'ar' : 'en'),
  );
  const [governorate, setGovernorate] = useState('');
  const [area, setArea] = useState('');
  const [city, setCity] = useState('');
  const [locationLat, setLocationLat] = useState<number | null>(null);
  const [locationLng, setLocationLng] = useState<number | null>(null);
  const [locating, setLocating] = useState(false);

  const [saving, setSaving] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({
    open: false,
    title: '',
  });

  useEffect(() => {
    let active = true;
    fetch('/api/profile', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          res: {
            data?: {
              display_name?: string;
              phone?: string;
              preferred_language?: 'en' | 'ar';
              governorate?: string | null;
              area?: string | null;
              city?: string | null;
              location_lat?: number | null;
              location_lng?: number | null;
            };
          } | null,
        ) => {
          if (!active || !res?.data) return;
          const data = res.data;
          if (typeof data.display_name === 'string') setDisplayName(data.display_name);
          if (typeof data.phone === 'string') setPhone(data.phone);
          if (data.preferred_language === 'en' || data.preferred_language === 'ar') {
            setPreferredLanguage(data.preferred_language);
          }
          if (typeof data.governorate === 'string') setGovernorate(data.governorate);
          if (typeof data.area === 'string') setArea(data.area);
          if (typeof data.city === 'string') setCity(data.city);
          if (typeof data.location_lat === 'number') setLocationLat(data.location_lat);
          if (typeof data.location_lng === 'number') setLocationLng(data.location_lng);
        },
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const visibleAreas = governorate
    ? LEBANON_AREAS.filter((a) => a.governorateId === governorate)
    : LEBANON_AREAS;

  const handleDetectLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setToast({ open: true, title: t('public.search.geoUnsupported'), variant: 'error' });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setLocating(false);
        if (!isWithinLebanonBounds(latitude, longitude)) {
          setToast({ open: true, title: t('public.search.lebanonOnlyGeoNotice'), variant: 'error' });
          return;
        }
        const nearest = findNearestLebanonArea(latitude, longitude).area;
        setGovernorate(nearest.governorateId);
        setArea(nearest.nameEn);
        setCity(nearest.nameEn);
        setLocationLat(latitude);
        setLocationLng(longitude);
      },
      () => {
        setLocating(false);
        setToast({ open: true, title: t('public.search.geoPermissionDenied'), variant: 'error' });
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          display_name: displayName.trim(),
          phone: phone.trim() || null,
          preferred_language: preferredLanguage,
          governorate: governorate || null,
          area: area.trim() || null,
          city: city.trim() || null,
          location_lat: locationLat,
          location_lng: locationLng,
        }),
      });
      if (!res.ok) {
        setToast({ open: true, title: t('common.error'), variant: 'error' });
        return;
      }
      writeSavedUserLocation({
        governorate: governorate || null,
        area: area.trim() || null,
        city: city.trim() || null,
        lat: locationLat,
        lng: locationLng,
        source: 'profile',
      });
      await refreshProfile();
      setToast({ open: true, title: t('profile.saved'), variant: 'success' });
      if (preferredLanguage !== locale) {
        switchLanguage(preferredLanguage);
      }
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleSwitchClinic = async (clinicId: string) => {
    setSwitchingId(clinicId);
    try {
      await switchClinic(clinicId);
      router.refresh();
    } finally {
      setSwitchingId(null);
    }
  };

  const clinics = profile?.clinics ?? [];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('profile.title')}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('profile.subtitle')}</p>
      </div>

      <Card>
        <form onSubmit={handleSave} className="space-y-5">
          <div className="flex items-center gap-3 pb-2">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0E7A8B]/10 text-[#0E7A8B] dark:text-[#3FA7B6]">
              <User className="h-6 w-6" />
            </div>
            <div>
              <p className="font-semibold text-slate-900 dark:text-white">
                {displayName || user?.email || 'User'}
              </p>
              <p className="text-xs text-slate-500 capitalize dark:text-slate-400">
                {profile?.role ? t(`roles.${profile.role}`) : 'Staff'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label={t('profile.displayName')}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
            />
            <Input label={t('profile.email')} value={user?.email ?? ''} disabled />
            <Input
              label={t('profile.phone')}
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+961 3 000 000"
            />
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {t('profile.preferredLanguage')}
              </label>
              <select
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as 'en' | 'ar')}
                className="form-input h-10 w-full text-sm"
              >
                <option value="en">English</option>
                <option value="ar">العربية</option>
              </select>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#0E7A8B] dark:text-[#3FA7B6]" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {t('profile.locationTitle')}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('profile.locationHint')}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDetectLocation}
                disabled={locating}
              >
                {locating ? (
                  <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LocateFixed className="me-1.5 h-3.5 w-3.5" />
                )}
                {t('profile.useCurrentLocation')}
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label={t('patients.country')}
                value={LEBANON_COUNTRY_NAME}
                disabled
                readOnly
              />
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {t('profile.governorate')}
                </label>
                <select
                  value={governorate}
                  onChange={(e) => {
                    const govId = e.target.value;
                    setGovernorate(govId);
                    const first = LEBANON_AREAS.find((a) => a.governorateId === govId);
                    if (first) {
                      setArea(first.nameEn);
                      setCity(first.nameEn);
                      setLocationLat(first.lat);
                      setLocationLng(first.lng);
                    } else {
                      setArea('');
                      setLocationLat(null);
                      setLocationLng(null);
                    }
                  }}
                  className="form-input h-10 w-full text-sm"
                >
                  <option value="">{t('profile.selectGovernorate')}</option>
                  {LEBANON_GOVERNORATES.map((g) => (
                    <option key={g.id} value={g.id}>
                      {isAr ? g.nameAr : g.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {t('profile.area')}
                </label>
                <select
                  value={area}
                  onChange={(e) => {
                    const nextArea = e.target.value;
                    setArea(nextArea);
                    const matched = LEBANON_AREAS.find((a) => a.nameEn === nextArea);
                    if (matched) {
                      setGovernorate(matched.governorateId);
                      setCity(matched.nameEn);
                      setLocationLat(matched.lat);
                      setLocationLng(matched.lng);
                    }
                  }}
                  className="form-input h-10 w-full text-sm"
                >
                  <option value="">{t('profile.selectArea')}</option>
                  {visibleAreas.map((a) => (
                    <option key={a.id} value={a.nameEn}>
                      {isAr ? a.nameAr : a.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <Input
                label={t('profile.city')}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder={t('profile.cityPlaceholder')}
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" loading={saving}>
              {t('common.save')}
            </Button>
          </div>
        </form>
      </Card>

      {clinics.length > 0 && (
        <Card title={t('profile.clinicsTitle')}>
          <div className="space-y-2.5">
            {clinics.map((c) => {
              const active = c.clinic_id === profile?.clinic_id;
              return (
                <div
                  key={c.clinic_id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0E7A8B]/10 text-[#0E7A8B] dark:text-[#3FA7B6]">
                      <Building2 className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{c.name}</p>
                      <p className="text-xs text-slate-500 capitalize dark:text-slate-400">{c.role}</p>
                    </div>
                  </div>
                  {active ? (
                    <Badge variant="success">
                      <Check className="me-1 h-3 w-3" />
                      {t('profile.activeClinic')}
                    </Badge>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={switchingId === c.clinic_id}
                      onClick={() => void handleSwitchClinic(c.clinic_id)}
                    >
                      {t('profile.switchClinic')}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <Toast
        open={toast.open}
        title={toast.title}
        variant={toast.variant}
        onOpenChange={() => setToast({ open: false, title: '' })}
      />
    </div>
  );
}
