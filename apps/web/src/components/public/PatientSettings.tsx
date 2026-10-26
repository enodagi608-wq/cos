'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Loader2, ShieldAlert, LogOut } from 'lucide-react';
import { Link } from '@/lib/i18n/config';

interface PatientProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  gender?: string | null;
  birth_date?: string | null;
  communication_preferences: { email: boolean; sms: boolean; whatsapp: boolean };
  consent_for_contact: boolean;
}

export function PatientSettings() {
  const t = useTranslations('public.patient');
  const router = useRouter();

  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [profile, setProfile] = useState<PatientProfile | null>(null);
  const [prefs, setPrefs] = useState({ email: true, sms: true, whatsapp: true });
  const [consent, setConsent] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [deleteRequested, setDeleteRequested] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    void fetch('/api/public/auth/me')
      .then(async res => {
        if (res.status === 401) {
          setSignedIn(false);
          return null;
        }
        const json = await res.json();
        setSignedIn(true);
        setProfile(json.data?.patient ?? null);
        if (json.data?.patient?.communication_preferences) {
          setPrefs(json.data.patient.communication_preferences);
        }
        setConsent(json.data?.patient?.consent_for_contact ?? true);
        return null;
      })
      .catch(() => setSignedIn(false));
  }, []);

  if (signedIn === false) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">{t('signInRequired')}</h1>
          <Link href="/patient/login" className="mt-6 inline-block rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700">
            {t('signIn')}
          </Link>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-blue-600 dark:text-blue-400" aria-label={t('loading')} />
      </div>
    );
  }

  const togglePref = (key: keyof typeof prefs) => {
    setPrefs(p => ({ ...p, [key]: !p[key] }));
    setSaved(false);
  };

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    setError('');
    try {
      const res = await fetch('/api/public/patient/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ communication_preferences: prefs, consent_for_contact: consent }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message ?? t('errors.saveFailed'));
        return;
      }
      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await fetch('/api/public/auth/me', { method: 'POST' });
    router.push('/patient/login');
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
    `relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${on ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'}`;
  const knobClass = (on: boolean) =>
    `inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0.5 rtl:-translate-x-0.5'}`;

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

      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900" aria-label={t('preferencesTitle')}>
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('preferencesTitle')}</h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('preferencesHint')}</p>
        <div className="mt-4 space-y-3">
          {(['email', 'sms', 'whatsapp'] as const).map(key => (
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
              onClick={() => { setConsent(c => !c); setSaved(false); }}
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
          className="mt-4 flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {t('savePreferences')}
        </button>
      </section>

      <section className="mt-4 rounded-2xl border border-red-200 bg-red-50/60 p-5 dark:border-red-900/60 dark:bg-red-950/30" aria-label={t('privacyTitle')}>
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

      <p className="mt-4 text-center text-sm">
        <Link href="/patient/appointments" className="font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300">
          {t('backToAppointments')}
        </Link>
      </p>
    </div>
  );
}
