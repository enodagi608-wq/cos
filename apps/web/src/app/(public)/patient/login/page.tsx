'use client';

import { Suspense, useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, Stethoscope, Eye, EyeOff } from 'lucide-react';
import { Link } from '@/lib/i18n/config';
import { EXAMPLE_TEST_ACCOUNTS } from '@cos/shared';

const IS_DEMO_MODE = process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === 'true';
const DEMO_PATIENT_ACCOUNT = EXAMPLE_TEST_ACCOUNTS.find((account) => account.role === 'patient');

function LoginInner() {
  const t = useTranslations('public.patient');
  const authT = useTranslations('auth');
  const router = useRouter();
  const searchParams = useSearchParams();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
      const requestedRedirect = searchParams.get('redirect');
      const safeRedirect =
        requestedRedirect && requestedRedirect.startsWith('/') && !requestedRedirect.startsWith('//')
          ? requestedRedirect
          : '/patient/dashboard';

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
        router.push(safeRedirect);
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
        router.push(safeRedirect);
      }
    } catch {
      setError(t('errors.network'));
      setLoading(false);
    }
  };

  const inputClass =
    'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E7A8B] focus:outline-none focus:ring-2 focus:ring-[#0E7A8B]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500';

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0E7A8B] text-white shadow-sm">
            <Stethoscope className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              {mode === 'login' ? t('signInTitle') : t('signUpTitle')}
            </h1>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              {mode === 'login' ? t('signInSubtitle') : t('signUpSubtitle')}
            </p>
          </div>
        </div>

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
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                className={`${inputClass} pe-10`}
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                minLength={8}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? authT('hidePassword') : authT('showPassword')}
                className="absolute inset-y-0 end-0 flex items-center pe-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {mode === 'signup' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
              <label className="flex items-start gap-3 text-sm text-slate-900 dark:text-slate-100">
                <input
                  type="checkbox"
                  checked={consentTreatment}
                  onChange={e => setConsentTreatment(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0E7A8B] focus:ring-[#0E7A8B] dark:border-slate-700"
                />
                <span>{t('consentTreatment')}</span>
              </label>
              <label className="flex items-start gap-3 text-sm text-slate-900 dark:text-slate-100">
                <input
                  type="checkbox"
                  checked={consentDataProcessing}
                  onChange={e => setConsentDataProcessing(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0E7A8B] focus:ring-[#0E7A8B] dark:border-slate-700"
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
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0E7A8B] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#0B5E6B] disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {mode === 'login' ? t('signIn') : t('createAccount')}
          </button>
        </form>

        {IS_DEMO_MODE && mode === 'login' && DEMO_PATIENT_ACCOUNT && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {t('demoAccountTitle')}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {t('demoAccountHint')}
            </p>
            <button
              type="button"
              onClick={() => setEmail(DEMO_PATIENT_ACCOUNT.email)}
              className="mt-2 flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs transition-colors hover:border-[#0E7A8B] dark:border-slate-700 dark:bg-slate-900 dark:hover:border-[#3FA7B6]"
            >
              <span className="font-mono text-slate-700 dark:text-slate-200" dir="ltr">
                {DEMO_PATIENT_ACCOUNT.email}
              </span>
              <span className="font-semibold text-[#0E7A8B] dark:text-[#3FA7B6]">
                {t('fillEmail')}
              </span>
            </button>
          </div>
        )}

        <p className="mt-4 text-center text-xs text-slate-400 dark:text-slate-500">{t('privacyNote')}</p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-4 text-sm">
          <Link href="/search" className="font-semibold text-[#0E7A8B] hover:text-[#0B5E6B] dark:text-[#3FA7B6]">
            {t('backToSearch')}
          </Link>
          <span className="text-slate-300 dark:text-slate-700">•</span>
          <Link href="/login" className="font-medium text-slate-600 hover:text-[#0E7A8B] dark:text-slate-400 dark:hover:text-[#3FA7B6]">
            {t('staffLoginLink')}
          </Link>
        </div>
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
