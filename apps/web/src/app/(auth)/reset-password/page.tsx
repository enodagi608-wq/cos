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

export default function ResetPasswordPage() {
  const t = useTranslations();
  const router = useRouter();
  const supabase = createClient();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  const pwCheck = password ? validatePassword(password) : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const pwCheck = validatePassword(password);
    if (!pwCheck.valid) {
      setError(pwCheck.errors[0]!);
      return;
    }

    if (password !== confirmPassword) {
      setError(t('auth.passwordsDoNotMatch'));
      return;
    }

    setLoading(true);

    const { error: updateError } = await supabase.auth.updateUser({ password });

    if (updateError) {
      setError(t('auth.authError'));
      setLoading(false);
      return;
    }

    setSuccess(true);
    setTimeout(() => router.push('/login'), 2000);
  };

  if (success) {
    return (
      <div className="space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-[#0F172A]">{t('auth.passwordResetSuccess')}</h1>
        </div>
        <Card className="text-center">
          <p className="text-sm text-[#64748B]">{t('auth.passwordResetSuccess')}</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-[#0F172A]">{t('auth.resetPasswordTitle')}</h1>
        <p className="mt-1 text-sm text-[#64748B]">{t('auth.resetPasswordSubtitle')}</p>
      </div>

      <Card>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <Input
              label={t('auth.newPassword')}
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
            {t('auth.resetPasswordButton')}
          </Button>
        </form>
      </Card>

      <p className="text-center text-sm text-[#64748B]">
        <Link href="/login" className="font-medium text-[#2563EB] hover:underline">
          {t('auth.login')}
        </Link>
      </p>
    </div>
  );
}
