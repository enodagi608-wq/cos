'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Link } from '@/lib/i18n/config';

export default function ForgotPasswordPage() {
  const t = useTranslations();
  const supabase = createClient();

  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });

    setLoading(false);

    if (resetError) {
      setError(t('auth.authError'));
      return;
    }

    setSent(true);
  };

  if (sent) {
    return (
      <div className="mx-auto max-w-md space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('auth.checkEmail')}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('auth.checkEmailSubtitle')}</p>
        </div>
        <Card className="text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('auth.checkEmailSubtitle')}</p>
        </Card>
        <p className="text-center text-sm text-slate-500 dark:text-slate-400">
          <Link href="/login" className="font-medium text-primary-600 dark:text-primary-400 hover:underline">
            {t('auth.login')}
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('auth.forgotPasswordTitle')}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('auth.forgotPasswordSubtitle')}</p>
      </div>

      <Card className="border border-slate-200 shadow-md shadow-slate-200/50 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label={t('auth.email')}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="doctor@clinic.com"
            required
            autoComplete="email"
          />

          {error && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}

          <Button type="submit" loading={loading} className="w-full shadow-sm">
            {t('auth.sendResetLink')}
          </Button>
        </form>
      </Card>

      <p className="text-center text-sm text-slate-500 dark:text-slate-400">
        <Link href="/login" className="font-medium text-primary-600 dark:text-primary-400 hover:underline">
          {t('auth.login')}
        </Link>
      </p>
    </div>
  );
}
