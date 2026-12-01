'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Loader2, LocateFixed, LogOut, MapPin, ShieldAlert } from 'lucide-react';
import { Link } from '@/lib/i18n/config';
import {
  LEBANON_AREAS,
  LEBANON_GOVERNORATES,
  findNearestLebanonArea,
  isWithinLebanonBounds,
} from '@/lib/lebanon/areas';
import { writeSavedUserLocation } from '@/lib/lebanon/user-location';

interface PatientProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  gender?: string | null;
  birth_date?: string | null;
  governorate?: string | null;
  area?: string | null;
  city?: string | null;
  communication_preferences: { email: boolean; sms: boolean; whatsapp: boolean };
  consent_for_contact: boolean;
}

export function PatientSettings() {
  const t = useTranslations('public.patient');
  const tProfile = useTranslations('profile');
  const tSearch = useTranslations('public.search');
  const locale = useLocale();
  const isAr = locale === 'ar';
  const router = useRouter();

  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [profile, setProfile] = useState<PatientProfile | null>(null);
  const [prefs, setPrefs] = useState({ email: true, sms: true, whatsapp: true });
  const [consent, setConsent] = useState(true);
  const [governorate, setGovernorate] = useState('');
  const [area, setArea] = useState('');
  const [city, setCity] = useState('');
  const [locating, setLocating] = useState(false);

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [deleteRequested, setDeleteRequested] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    void fetch('/api/public/auth/me')
      .then(async (res) => {
        if (res.status === 401) {
          setSignedIn(false);
          return null;
        }
        const json = await res.json();
        setSignedIn(true);
        const p = (json.data?.patient ?? null) as PatientProfile | null;
        setProfile(p);
        if (p?.communication_preferences) {
          setPrefs(p.communication_preferences);
        }
        setConsent(p?.consent_for_contact ?? true);
        if (p?.governorate) setGovernorate(p.governorate);
        if (p?.area) setArea(p.area);
        if (p?.city) setCity(p.city);
        return null;
      })
      .catch(() => setSignedIn(false));
  }, []);

  if (signedIn === false) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">{t('signInRequired')}</h1>
          <Link
            href="/login?redirect=/patient/settings"
            className="mt-6 inline-block rounded-xl bg-[#0E7A8B] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0B5E6B]"
          >
            {t('signIn')}
          </Link>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#0E7A8B] dark:text-[#3FA7B6]" aria-label={t('loading')} />
      </div>
    );
  }

  const visibleAreas = governorate
    ? LEBANON_AREAS.filter((a) => a.governorateId === governorate)
    : LEBANON_AREAS;

  const togglePref = (key: keyof typeof prefs) => {
    setPrefs((p) => ({ ...p, [key]: !p[key] }));
    setSaved(false);
  };

  const handleUseCurrentLocation = () => {
    setError('');
    setSaved(false);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError(tSearch('geoUnsupported'));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setLocating(false);
        if (!isWithinLebanonBounds(latitude, longitude)) {
          setError(tSearch('lebanonOnlyGeoNotice'));
          return;
        }
        const nearest = findNearestLebanonArea(latitude, longitude).area;
        setGovernorate(nearest.governorateId);
        setArea(nearest.nameEn);
        setCity(nearest.nameEn);
      },
      () => {
        setLocating(false);
        setError(tSearch('geoPermissionDenied'));
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  };

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    setError('');
    try {
      const res = await fetch('/api/public/patient/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          communication_preferences: prefs,
          consent_for_contact: consent,
          governorate: governorate || null,
          area: area.trim() || null,
          city: city.trim() || null,
        }),
      });
      const json = (await res.json()) as {
        message?: string;
        data?: { location_lat?: number | null; location_lng?: number | null };
      };
      if (!res.ok) {
        setError(json.message ?? t('errors.saveFailed'));
        return;
      }
      writeSavedUserLocation({
        governorate: governorate || null,
        area: area.trim() || null,
        city: city.trim() || null,
        lat: json.data?.location_lat ?? null,
        lng: json.data?.location_lng ?? null,
        source: 'profile',
      });
      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await fetch('/api/public/auth/me', { method: 'POST' });
    router.push('/login');
  };

  const handleDeleteRequest = async () => {
    setDeleteBusy(true);
    setError('');
    try {
      const res = await fetch('/api/public/patient/delete-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: '' }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message ?? t('errors.deleteRequestFailed'));
        return;
      }
      setDeleteRequested(true);
    } finally {
      setDeleteBusy(false);
    }
  };

  const toggleClass = (on: boolean) =>
    `relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${on ? 'bg-[#0E7A8B]' : 'bg-slate-300 dark:bg-slate-700'}`;
  const knobClass = (on: boolean) =>
    `inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0.5 rtl:-translate-x-0.5'}`;
  const inputClass =
    'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0E7A8B] focus:outline-none focus:ring-2 focus:ring-[#0E7A8B]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

  return (
    <div className="mx-auto max-w-xl px-4 pb-16">
      <div className="mt-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t('settingsTitle')}</h1>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" /> {t('signOut')}
        </button>
      </div>

      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('profileTitle')}</h2>
        <dl className="mt-3 space-y-2 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500 dark:text-slate-400">{t('name')}</dt>
            <dd className="font-semibold text-slate-900 dark:text-slate-100">{profile.name}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500 dark:text-slate-400">{t('email')}</dt>
            <dd className="font-semibold text-slate-900 dark:text-slate-100" dir="ltr">{profile.email}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500 dark:text-slate-400">{t('phone')}</dt>
            <dd className="font-semibold text-slate-900 dark:text-slate-100" dir="ltr">{profile.phone}</dd>
          </div>
        </dl>
      </div>

      {/* Location & City Settings */}
      <section
        className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
        aria-label={tProfile('locationTitle')}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <MapPin className="h-4 w-4 text-[#0E7A8B] dark:text-[#3FA7B6]" aria-hidden="true" />
              {tProfile('locationTitle')}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{tProfile('locationHint')}</p>
          </div>
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={locating}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#0E7A8B] px-3 py-1.5 text-xs font-semibold text-[#0E7A8B] hover:bg-[#0E7A8B]/5 disabled:opacity-60 dark:border-[#3FA7B6] dark:text-[#3FA7B6]"
          >
            {locating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LocateFixed className="h-3.5 w-3.5" />}
            <span>{tProfile('useCurrentLocation')}</span>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="patient_gov" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              {tProfile('governorate')}
            </label>
            <select
              id="patient_gov"
              value={governorate}
              onChange={(e) => {
                const govId = e.target.value;
                setGovernorate(govId);
                setSaved(false);
                const first = LEBANON_AREAS.find((a) => a.governorateId === govId);
                if (first) {
                  setArea(first.nameEn);
                  setCity(first.nameEn);
                } else {
                  setArea('');
                }
              }}
              className={inputClass}
            >
              <option value="">{tProfile('selectGovernorate')}</option>
              {LEBANON_GOVERNORATES.map((g) => (
                <option key={g.id} value={g.id}>
                  {isAr ? g.nameAr : g.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="patient_area" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              {tProfile('area')}
            </label>
            <select
              id="patient_area"
              value={area}
              onChange={(e) => {
                const nextArea = e.target.value;
                setArea(nextArea);
                setSaved(false);
                const matched = LEBANON_AREAS.find((a) => a.nameEn === nextArea);
                if (matched) {
                  setGovernorate(matched.governorateId);
                  setCity(matched.nameEn);
                }
              }}
              className={inputClass}
            >
              <option value="">{tProfile('selectArea')}</option>
              {visibleAreas.map((a) => (
                <option key={a.id} value={a.nameEn}>
                  {isAr ? a.nameAr : a.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="patient_city" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              {tProfile('city')}
            </label>
            <input
              id="patient_city"
              type="text"
              value={city}
              onChange={(e) => {
                setCity(e.target.value);
                setSaved(false);
              }}
              placeholder={tProfile('cityPlaceholder')}
              className={inputClass}
            />
          </div>
        </div>
      </section>

      <section
        className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
        aria-label={t('preferencesTitle')}
      >
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('preferencesTitle')}</h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('preferencesHint')}</p>
        <div className="mt-4 space-y-3">
          {(['email', 'sms', 'whatsapp'] as const).map((key) => (
            <div key={key} className="flex items-center justify-between gap-3">
              <label htmlFor={`pref_${key}`} className="text-sm text-slate-700 dark:text-slate-300">
                {t(`pref.${key}`)}
              </label>
              <button
                id={`pref_${key}`}
                type="button"
                role="switch"
                aria-checked={prefs[key]}
                onClick={() => togglePref(key)}
                className={toggleClass(prefs[key])}
              >
                <span className={knobClass(prefs[key])} aria-hidden="true" />
              </button>
            </div>
          ))}
          <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
            <label htmlFor="pref_contact" className="text-sm text-slate-700 dark:text-slate-300">
              {t('consentContact')}
            </label>
            <button
              id="pref_contact"
              type="button"
              role="switch"
              aria-checked={consent}
              onClick={() => {
                setConsent((c) => !c);
                setSaved(false);
              }}
              className={toggleClass(consent)}
            >
              <span className={knobClass(consent)} aria-hidden="true" />
            </button>
          </div>
        </div>
        {error && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
        {saved && <p className="mt-3 text-sm font-medium text-emerald-600 dark:text-emerald-400">{t('saved')}</p>}
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="mt-4 flex items-center gap-2 rounded-xl bg-[#0E7A8B] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0B5E6B] disabled:opacity-60"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {t('savePreferences')}
        </button>
      </section>

      <section
        className="mt-4 rounded-2xl border border-red-200 bg-red-50/60 p-5 dark:border-red-900/60 dark:bg-red-950/30"
        aria-label={t('privacyTitle')}
      >
        <h2 className="flex items-center gap-2 text-sm font-semibold text-red-700 dark:text-red-400">
          <ShieldAlert className="h-4 w-4" aria-hidden="true" /> {t('privacyTitle')}
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-red-800/80 dark:text-red-300/80">{t('privacyHint')}</p>
        {deleteRequested ? (
          <p className="mt-3 text-sm font-medium text-emerald-600 dark:text-emerald-400">{t('deleteRequested')}</p>
        ) : (
          <button
            type="button"
            onClick={() => void handleDeleteRequest()}
            disabled={deleteBusy}
            className="mt-3 rounded-xl border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
          >
            {deleteBusy ? t('requesting') : t('requestDeletion')}
          </button>
        )}
      </section>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-sm">
        <Link
          href="/patient/dashboard"
          className="font-semibold text-[#0E7A8B] hover:text-[#0B5E6B] dark:text-[#3FA7B6] dark:hover:text-[#7DD3DE]"
        >
          {t('dashboard.title')}
        </Link>
        <span className="text-slate-300 dark:text-slate-700">•</span>
        <Link
          href="/patient/appointments"
          className="font-medium text-slate-600 hover:text-[#0E7A8B] dark:text-slate-400 dark:hover:text-[#3FA7B6]"
        >
          {t('backToAppointments')}
        </Link>
      </div>
    </div>
  );
}
