'use client';

import { useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Link } from '@/lib/i18n/config';
import { EXAMPLE_TEST_ACCOUNTS } from '@cos/shared';
import { Stethoscope, AlertCircle, Eye, EyeOff } from 'lucide-react';

const IS_DEMO_MODE = process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === 'true';
const STAFF_AND_PLATFORM_ACCOUNTS = EXAMPLE_TEST_ACCOUNTS.filter(
  (account) => account.role !== 'patient',
);

function LoginForm() {
  const t = useTranslations();
  const locale = useLocale();
  const isAr = locale === 'ar';
  const searchParams = useSearchParams();
  const requestedRedirect = searchParams.get('redirect');
  const setupPending = searchParams.get('setup') === 'pending';
  const initialEmail = searchParams.get('email') ?? '';
  const safeRequestedRedirect =
    requestedRedirect?.startsWith('/') && !requestedRedirect.startsWith('//') && requestedRedirect !== '/login'
      ? requestedRedirect
      : null;
  const [rememberMe, setRememberMe] = useState(true);

  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const loginRes = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (!loginRes.ok) {
        const errBody = (await loginRes.json().catch(() => ({}))) as { message?: string };
        setError(errBody.message || t('auth.authError'));
        return;
      }

      let target = safeRequestedRedirect ?? '/dashboard';
      try {
        const res = await fetch('/api/auth/session-role', { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as {
            roleType?: 'platform_admin' | 'staff' | 'patient';
            isPlatformAdmin?: boolean;
            hasClinic?: boolean;
            redirectPath?: string;
            adminUrl?: string | null;
          };
          if (data.isPlatformAdmin && !data.hasClinic && data.adminUrl && !safeRequestedRedirect) {
            window.location.assign(data.adminUrl);
            return;
          }
          if (data.roleType === 'patient') {
            target = safeRequestedRedirect?.startsWith('/patient')
              ? safeRequestedRedirect
              : (data.redirectPath || '/patient/appointments');
          } else {
            target = safeRequestedRedirect && !safeRequestedRedirect.startsWith('/patient')
              ? safeRequestedRedirect
              : (data.redirectPath || '/dashboard');
          }
        }
      } catch {
        // Fallback to target if session-role lookup fails
      }

      window.location.assign(target);
    } catch {
      setError(t('auth.authError'));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    const supabase = createClient(true);
    const { error: oAuthError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });

    if (oAuthError) {
      setError(t('auth.authError'));
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div className="text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0E7A8B] text-white shadow-sm">
          <Stethoscope className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t('auth.welcomeBack')}
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {isAr
            ? 'سجّل الدخول بحساب العيادة أو الطبيب أو المريض'
            : 'Sign in with your clinic, doctor, or patient account'}
        </p>
      </div>

      {setupPending && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            {isAr
              ? 'يرجى إعداد متغيرات بيئة Supabase لتفعيل تسجيل الدخول الكامل والبيانات السحابية.'
              : 'Configure your Supabase environment variables to activate live clinic authentication and data.'}
          </p>
        </div>
      )}

      <Card className="border border-slate-200 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
        <form onSubmit={handleEmailLogin} className="space-y-4">
          <Input
            label={t('auth.email')}
            type="email"
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="doctor@clinic.com"
            required
            autoComplete="email"
          />

          <Input
            label={t('auth.password')}
            type={showPassword ? 'text' : 'password'}
            dir="ltr"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            required
            autoComplete="current-password"
            rightIcon={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
          />

          <div className="flex items-center justify-between text-sm">
            <label className="flex cursor-pointer items-center gap-2 text-slate-600 dark:text-slate-400">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#0E7A8B] focus:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800"
              />
              <span>{t('auth.rememberMe')}</span>
            </label>
            <Link
              href="/forgot-password"
              className="font-medium text-[#0E7A8B] hover:underline dark:text-[#3FA7B6]"
            >
              {t('auth.forgotPassword')}
            </Link>
          </div>

          {error && (
            <div
              className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-600 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400"
              role="alert"
            >
              {error}
            </div>
          )}

          <Button type="submit" loading={loading} className="w-full shadow-sm">
            {loading ? t('auth.signingIn') : t('auth.login')}
          </Button>
        </form>

        <div className="relative my-5">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-slate-200 dark:border-slate-800" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-white px-2 text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              {t('auth.orContinueWith')}
            </span>
          </div>
        </div>

        <Button type="button" variant="outline" className="w-full" onClick={handleGoogleLogin}>
          <svg className="me-2 h-4 w-4" viewBox="0 0 24 24" fill="none">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
          </svg>
          {t('auth.continueWithGoogle')}
        </Button>
      </Card>

      {IS_DEMO_MODE && (
        <Card className="border border-slate-200 bg-slate-50/70 p-4 shadow-none dark:border-slate-800 dark:bg-slate-900/70">
          <div className="mb-2.5">
            <h2 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {t('auth.demoAccountsTitle')}
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {t('auth.demoAccountsHint')}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {STAFF_AND_PLATFORM_ACCOUNTS.map((account) => (
              <button
                key={account.role}
                type="button"
                onClick={() => setEmail(account.email)}
                className="flex flex-col items-start rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-start text-xs transition-colors hover:border-[#0E7A8B] hover:bg-teal-50/40 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-[#3FA7B6]"
              >
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {t(`roles.${account.role}`)}
                </span>
                <span className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400" dir="ltr">
                  {account.email}
                </span>
              </button>
            ))}
          </div>
        </Card>
      )}

      <div className="space-y-1.5 text-center text-sm text-slate-500 dark:text-slate-400">
        <p>
          {t('auth.noAccount')}{' '}
          <Link href="/register" className="font-semibold text-[#0E7A8B] hover:underline dark:text-[#3FA7B6]">
            {t('auth.register')}
          </Link>
        </p>
        <p className="text-xs">
          {t('auth.patientPortalLink')}{' '}
          <Link href="/patient/login" className="font-medium text-[#0E7A8B] hover:underline dark:text-[#3FA7B6]">
            {t('auth.goToPatientPortal')}
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
