'use client';

import { Suspense, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Link } from '@/lib/i18n/config';

function LoginInner() {
  const t = useTranslations('public.patient');
  const router = useRouter();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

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
          body: JSON.stringify({ email, password, first_name: firstName, last_name: lastName, phone }),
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
    'w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20';

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
        <h1 className="text-xl font-bold text-[#0F172A]">
          {mode === 'login' ? t('signInTitle') : t('signUpTitle')}
        </h1>
        <p className="mt-1 text-sm text-[#64748B]">
          {mode === 'login' ? t('signInSubtitle') : t('signUpSubtitle')}
        </p>

        <div className="mt-4 flex rounded-xl bg-[#F1F5F9] p-1 text-sm font-medium" role="tablist" aria-label={t('mode')}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => { setMode('login'); setError(''); }}
            className={`flex-1 rounded-lg px-3 py-2 transition-colors ${mode === 'login' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#64748B]'}`}
          >
            {t('signIn')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            onClick={() => { setMode('signup'); setError(''); }}
            className={`flex-1 rounded-lg px-3 py-2 transition-colors ${mode === 'signup' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#64748B]'}`}
          >
            {t('signUp')}
          </button>
        </div>

        <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
          {mode === 'signup' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="first_name" className="mb-1 block text-xs font-medium text-[#475569]">
                  {t('firstName')} *
                </label>
                <input id="first_name" className={inputClass} value={firstName} onChange={e => setFirstName(e.target.value)} required autoComplete="given-name" />
              </div>
              <div>
                <label htmlFor="last_name" className="mb-1 block text-xs font-medium text-[#475569]">
                  {t('lastName')} *
                </label>
                <input id="last_name" className={inputClass} value={lastName} onChange={e => setLastName(e.target.value)} required autoComplete="family-name" />
              </div>
            </div>
          )}
          {mode === 'signup' && (
            <div>
              <label htmlFor="phone" className="mb-1 block text-xs font-medium text-[#475569]">
                {t('phone')} *
              </label>
              <input id="phone" type="tel" dir="ltr" className={inputClass} value={phone} onChange={e => setPhone(e.target.value)} required autoComplete="tel" />
            </div>
          )}
          <div>
            <label htmlFor="email" className="mb-1 block text-xs font-medium text-[#475569]">
              {t('email')} *
            </label>
            <input id="email" type="email" dir="ltr" className={inputClass} value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" />
          </div>
          <div>
            <label htmlFor="password" className="mb-1 block text-xs font-medium text-[#475569]">
              {t('password')} *
            </label>
            <input id="password" type="password" dir="ltr" className={inputClass} value={password} onChange={e => setPassword(e.target.value)} required minLength={8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {mode === 'login' ? t('signIn') : t('createAccount')}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-[#94A3B8]">{t('privacyNote')}</p>
        <p className="mt-2 text-center text-sm">
          <Link href="/search" className="font-medium text-[#2563EB] hover:text-[#1D4ED8]">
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
