'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Link } from '@/lib/i18n/config';
import { validatePassword } from '@/lib/utils/password';

export default function RegisterPage() {
  const t = useTranslations();
  const router = useRouter();
  const supabase = createClient();

  const [orgName, setOrgName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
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

    const { data: authData, error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          organization_name: orgName,
        },
      },
    });

    if (authError || !authData.user) {
      setError(t('auth.registerError'));
      setLoading(false);
      return;
    }

    const { error: profileError } = await supabase.from('users').insert({
      auth_uid: authData.user.id,
      email: email,
      display_name: orgName,
    });

    if (profileError) {
      setError(t('auth.registerError'));
      setLoading(false);
      return;
    }

    router.push('/onboarding/clinic-info');
  };

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-[#0F172A]">{t('auth.createAccountTitle')}</h1>
        <p className="mt-1 text-sm text-[#64748B]">{t('auth.createAccountSubtitle')}</p>
      </div>

      <Card>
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
              <ul className="space-y-0.5">
                {pwCheck.errors.map((err, i) => (
                  <li key={i} className="text-xs text-[#EF4444]">{err}</li>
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

          {error && <p className="text-sm text-[#EF4444]" role="alert">{error}</p>}

          <Button type="submit" loading={loading} className="w-full">
            {loading ? t('auth.creatingAccount') : t('auth.register')}
          </Button>
        </form>
      </Card>

      <p className="text-center text-sm text-[#64748B]">
        {t('auth.hasAccount')}{' '}
        <Link href="/login" className="font-medium text-[#2563EB] hover:underline">
          {t('auth.login')}
        </Link>
      </p>
    </div>
  );
}
