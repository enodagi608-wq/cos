'use client';

import { Suspense, useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Link } from '@/lib/i18n/config';

function LoginInner() {
  const t = useTranslations('public.patient');
  const router = useRouter();
  const searchParams = useSearchParams();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [clinicSlug, setClinicSlug] = useState(searchParams.get('clinic') ?? '');
  const [consentTreatment, setConsentTreatment] = useState(false);
  const [consentDataProcessing, setConsentDataProcessing] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (searchParams.get('clinic')) {
      setClinicSlug(searchParams.get('clinic') ?? '');
    }
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (mode === 'login') {
        const res = await fetch('/api/public/auth', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const json = await res.json();
        if (!res.ok) {
          setError(json.message ?? t('errors.loginFailed'));
          setLoading(false);
          return;
        }
        router.push('/patient/appointments');
      } else {
        const res = await fetch('/api/public/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email,
            password,
            first_name: firstName,
            last_name: lastName,
            phone,
            clinic_slug: clinicSlug || undefined,
            consent_for_treatment: consentTreatment,
            consent_for_data_processing: consentDataProcessing,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          setError(json.message ?? t('errors.signupFailed'));
          setLoading(false);
          return;
        }
        router.push('/patient/appointments');
      }
    } catch {
      setError(t('errors.network'));
      setLoading(false);
    }
  };

  const inputClass =
    'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500';

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          {mode === 'login' ? t('signInTitle') : t('signUpTitle')}
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {mode === 'login' ? t('signInSubtitle') : t('signUpSubtitle')}
        </p>

        <div className="mt-4 flex rounded-xl bg-slate-100 p-1 text-sm font-medium dark:bg-slate-800" role="tablist" aria-label={t('mode')}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => { setMode('login'); setError(''); }}
            className={`flex-1 rounded-lg px-3 py-2 transition-colors ${mode === 'login' ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'}`}
          >
            {t('signIn')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            onClick={() => { setMode('signup'); setError(''); }}
            className={`flex-1 rounded-lg px-3 py-2 transition-colors ${mode === 'signup' ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'}`}
          >
            {t('signUp')}
          </button>
        </div>

        <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
          {mode === 'signup' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="first_name" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('firstName')} *
                </label>
                <input id="first_name" className={inputClass} value={firstName} onChange={e => setFirstName(e.target.value)} required autoComplete="given-name" />
              </div>
              <div>
                <label htmlFor="last_name" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('lastName')} *
                </label>
                <input id="last_name" className={inputClass} value={lastName} onChange={e => setLastName(e.target.value)} required autoComplete="family-name" />
              </div>
            </div>
          )}
          {mode === 'signup' && (
            <div>
              <label htmlFor="phone" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('phone')} *
              </label>
              <input id="phone" type="tel" dir="ltr" className={inputClass} value={phone} onChange={e => setPhone(e.target.value)} required autoComplete="tel" />
            </div>
          )}
          {mode === 'signup' && clinicSlug && (
            <div>
              <label htmlFor="clinic_slug" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('clinicSlug')} *
              </label>
              <input id="clinic_slug" className={inputClass} value={clinicSlug} onChange={e => setClinicSlug(e.target.value)} required autoComplete="off" />
            </div>
          )}
          <div>
            <label htmlFor="email" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('email')} *
            </label>
            <input id="email" type="email" dir="ltr" className={inputClass} value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" />
          </div>
          <div>
            <label htmlFor="password" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('password')} *
            </label>
            <input id="password" type="password" dir="ltr" className={inputClass} value={password} onChange={e => setPassword(e.target.value)} required minLength={8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
          </div>

          {mode === 'signup' && (
            <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <label className="flex items-start gap-3 text-sm text-[#0F172A]">
                <input
                  type="checkbox"
                  checked={consentTreatment}
                  onChange={e => setConsentTreatment(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#2563EB] focus:ring-[#2563EB]"
                />
                <span>{t('consentTreatment')}</span>
              </label>
              <label className="flex items-start gap-3 text-sm text-[#0F172A]">
                <input
                  type="checkbox"
                  checked={consentDataProcessing}
                  onChange={e => setConsentDataProcessing(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#2563EB] focus:ring-[#2563EB]"
                />
                <span>{t('consentDataProcessing')}</span>
              </label>
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {mode === 'login' ? t('signIn') : t('createAccount')}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-slate-400 dark:text-slate-500">{t('privacyNote')}</p>
        <p className="mt-2 text-center text-sm">
          <Link href="/search" className="font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300">
            {t('backToSearch')}
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function PatientLoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginInner />
    </Suspense>
  );
}
