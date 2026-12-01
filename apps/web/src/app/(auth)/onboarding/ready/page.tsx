'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export default function ReadyPage() {
  const t = useTranslations();
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleFinish = async () => {
    setLoading(true);
    try {
      await fetch('/api/onboarding/complete', { method: 'POST' });
    } catch {
      // Navigate to dashboard even if completion already marked
    } finally {
      router.push('/dashboard');
    }
  };

  return (
    <Card
      className="border border-slate-200 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:shadow-none"
      title={t('onboarding.ready.title')}
      description={t('onboarding.ready.description')}
    >
      <div className="flex flex-col items-center gap-6 py-8 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <Check className="h-10 w-10" />
        </div>
        <div className="space-y-2">
          <p className="text-slate-600 dark:text-slate-400">{t('onboarding.ready.summary')}</p>
        </div>
        <Button type="button" size="lg" loading={loading} onClick={() => void handleFinish()}>
          {t('onboarding.ready.goToDashboard')}
        </Button>
      </div>
    </Card>
  );
}
