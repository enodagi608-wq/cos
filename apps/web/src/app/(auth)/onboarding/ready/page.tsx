'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export default function ReadyPage() {
  const t = useTranslations();
  const router = useRouter();

  const handleFinish = () => {
    router.push('/dashboard');
  };

  return (
    <Card className="border border-slate-200 shadow-md shadow-slate-200/50 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none" title={t('onboarding.ready.title')} description={t('onboarding.ready.description')}>
      <div className="flex flex-col items-center gap-6 py-8">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#22C55E]/10">
          <svg className="h-10 w-10 text-[#22C55E]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <div className="space-y-2">
          <p className="text-[#64748B]">{t('onboarding.ready.summary')}</p>
        </div>
        <Button size="lg" onClick={handleFinish}>
          {t('onboarding.ready.goToDashboard')}
        </Button>
      </div>
    </Card>
  );
}
