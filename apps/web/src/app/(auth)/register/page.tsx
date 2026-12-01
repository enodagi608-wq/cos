'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Link } from '@/lib/i18n/config';
import { validatePassword } from '@/lib/utils/password';
import { Stethoscope, Eye, EyeOff } from 'lucide-react';

function RegisterForm() {
  const t = useTranslations();
  const searchParams = useSearchParams();
  const supabase = createClient();

  const [orgName, setOrgName] = useState(searchParams.get('clinic') ?? '');
  const [email, setEmail] = useState(searchParams.get('email') ?? '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  const selectedPlan = searchParams.get('plan');
  const selectedInterval = searchParams.get('interval');

  const validate = (): string | null => {
    if (!orgName.trim() || !email.trim() || !password) return t('auth.fieldRequired');
    if (password !== confirmPassword) return t('auth.passwordsDoNotMatch');

    const pwCheck = validatePassword(password);
    if (!pwCheck.valid) return t('auth.passwordMinLength');
    return null;
  };

  const hasMinLen = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /\d/.test(password);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);

    try {
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            role: 'owner',
            organization_name: orgName,
          },
        },
      });

      if (authError || !authData.user) {
        setError(authError?.message || t('auth.registerError'));
        return;
      }

      if (!authData.session) {
        setNotice(t('auth.confirmationEmailSent'));
        return;
      }

      try {
        const { data: userRow } = await supabase
          .from('users')
          .select('id')
          .eq('auth_uid', authData.user.id)
          .maybeSingle();
        if (userRow) {
          await supabase.from('users').update({ registration_status: 'plan_pending' }).eq('id', userRow.id);
        }
      } catch {
        // ignore if user trigger not yet replicated
      }

      const nextParams = new URLSearchParams();
      if (selectedPlan) nextParams.set('plan', selectedPlan);
      if (selectedInterval) nextParams.set('interval', selectedInterval);
      const qs = nextParams.toString();
      window.location.assign(`/select-plan${qs ? `?${qs}` : ''}`);
    } catch {
      setError(t('auth.registerError'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div className="text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0E7A8B] text-white shadow-sm">
          <Stethoscope className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t('auth.createAccountTitle')}
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {t('auth.createAccountSubtitle')}
        </p>
      </div>

      <Card className="border border-slate-200 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
        <form onSubmit={handleRegister} className="space-y-4">
          <Input
            label={t('auth.organizationName')}
            value={orgName}
            onChange={(e) => setOrgName(e.target.value)}
            placeholder={t('auth.organizationNamePlaceholder')}
            required
            autoComplete="organization"
          />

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

          <div className="space-y-1.5">
            <Input
              label={t('auth.password')}
              type={showPassword ? 'text' : 'password'}
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              autoComplete="new-password"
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
            {password.length > 0 && (
              <ul className="grid grid-cols-1 gap-1 pt-1 text-xs sm:grid-cols-2">
                {[
                  { ok: hasMinLen, text: t('auth.passwordRules.minLength') },
                  { ok: hasUpper, text: t('auth.passwordRules.uppercase') },
                  { ok: hasLower, text: t('auth.passwordRules.lowercase') },
                  { ok: hasDigit, text: t('auth.passwordRules.number') },
                ].map((rule, i) => (
                  <li
                    key={i}
                    className={
                      rule.ok
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }
                  >
                    {rule.ok ? '✓ ' : '• '}
                    {rule.text}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <Input
            label={t('auth.confirmPassword')}
            type={showConfirmPassword ? 'text' : 'password'}
            dir="ltr"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="••••••••"
            required
            autoComplete="new-password"
            rightIcon={
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={showConfirmPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
              >
                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
          />

          {error && (
            <div
              className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-600 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400"
              role="alert"
            >
              {error}
            </div>
          )}
          {notice && (
            <div
              className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300"
              role="status"
            >
              {notice}
            </div>
          )}

          <Button type="submit" loading={loading} className="w-full shadow-sm">
            {loading ? t('auth.creatingAccount') : t('auth.register')}
          </Button>
        </form>
      </Card>

      <div className="space-y-1.5 text-center text-sm text-slate-500 dark:text-slate-400">
        <p>
          {t('auth.hasAccount')}{' '}
          <Link href="/login" className="font-semibold text-[#0E7A8B] hover:underline dark:text-[#3FA7B6]">
            {t('auth.login')}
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

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterForm />
    </Suspense>
  );
}
