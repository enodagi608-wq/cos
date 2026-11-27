'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Link } from '@/lib/i18n/config';
import { validatePassword } from '@/lib/utils/password';

export default function RegisterPage() {
  const t = useTranslations();
  const supabase = createClient();

  const [orgName, setOrgName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  const validate = (): string | null => {
    if (!orgName.trim() || !email.trim() || !password) return t('auth.fieldRequired');
    if (password !== confirmPassword) return t('auth.passwordsDoNotMatch');

    const pwCheck = validatePassword(password);
    if (!pwCheck.valid) return pwCheck.errors[0]!;
    return null;
  };

  const pwCheck = password ? validatePassword(password) : null;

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

      // Update registration status
      try {
        const { data: userRow } = await supabase.from('users').select('id').eq('auth_uid', authData.user.id).maybeSingle();
        if (userRow) {
          await supabase.from('users').update({ registration_status: 'plan_pending' }).eq('id', userRow.id);
        }
      } catch (e) {
        // ignore
      }

      window.location.assign('/select-plan');
    } catch {
      setError(t('auth.registerError'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('auth.createAccountTitle')}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('auth.createAccountSubtitle')}</p>
      </div>

      <Card className="border border-slate-200 shadow-md shadow-slate-200/50 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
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
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="doctor@clinic.com"
            required
            autoComplete="email"
          />

          <div className="space-y-1">
            <Input
              label={t('auth.password')}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              autoComplete="new-password"
            />
            {pwCheck && !pwCheck.valid && (
              <ul className="space-y-0.5 pt-1">
                {pwCheck.errors.map((err, i) => (
                  <li key={i} className="text-xs text-red-500 dark:text-red-400 dark:text-red-400">{err}</li>
                ))}
              </ul>
            )}
          </div>

          <Input
            label={t('auth.confirmPassword')}
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="••••••••"
            required
            autoComplete="new-password"
          />

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-600 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400" role="alert">
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300" role="status">
              {notice}
            </div>
          )}

          <Button type="submit" loading={loading} className="w-full shadow-sm">
            {loading ? t('auth.creatingAccount') : t('auth.register')}
          </Button>
        </form>
      </Card>

      <p className="text-center text-sm text-slate-500 dark:text-slate-400">
        {t('auth.hasAccount')}{' '}
        <Link href="/login" className="font-semibold text-primary-600 hover:underline dark:text-primary-400">
          {t('auth.login')}
        </Link>
      </p>
    </div>
  );
}
