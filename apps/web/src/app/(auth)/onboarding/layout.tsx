'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

const steps = [
  { key: 'clinic-info', label: 'onboarding.steps.clinicInfo' },
  { key: 'working-hours', label: 'onboarding.steps.workingHours' },
  { key: 'add-doctors', label: 'onboarding.steps.addDoctors' },
  { key: 'add-services', label: 'onboarding.steps.addServices' },
  { key: 'invite-staff', label: 'onboarding.steps.inviteStaff' },
  { key: 'ready', label: 'onboarding.steps.ready' },
];

export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const supabase = createClient();
    const checkStatus = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          router.push('/login');
          return;
        }
        const { data: userRow } = await supabase
          .from('users')
          .select('registration_status')
          .eq('auth_uid', user.id)
          .maybeSingle();
        if (userRow?.registration_status === 'plan_pending' || userRow?.registration_status === 'email_unverified') {
          router.push('/select-plan');
          return;
        }
      } catch {
        // Ignore transient checks
      } finally {
        setChecking(false);
      }
    };
    void checkStatus();
  }, [router]);

  if (checking) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-sm text-slate-500 dark:text-slate-400">{t('common.loading')}</div>
      </div>
    );
  }

  const currentStep = steps.findIndex((s) => pathname.includes(s.key));
  const activeIndex = currentStep === -1 ? 0 : currentStep;
  const progress = ((activeIndex + 1) / steps.length) * 100;
  const activeLabel = steps[activeIndex] ? t(steps[activeIndex].label) : '';

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:py-12">
      <div className="mb-6 text-center">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#0E7A8B] dark:text-[#3FA7B6]">
          {t('app.fullName')}
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
          {t('onboarding.title')}
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('onboarding.subtitle')}</p>
      </div>

      {/* Mobile Step Header */}
      <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:hidden">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-900 dark:text-white">
            {activeIndex + 1} / {steps.length}
          </span>
          <span className="font-medium text-[#0E7A8B] dark:text-[#3FA7B6]">{activeLabel}</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div
            className="h-2 rounded-full bg-[#0E7A8B] transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Desktop / Tablet Stepper */}
      <div className="mb-8 hidden sm:block">
        <div className="flex items-center justify-between">
          {steps.map((step, i) => {
            const isCompleted = i < activeIndex;
            const isCurrent = i === activeIndex;

            return (
              <div key={step.key} className="flex flex-col items-center">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold transition-all ${
                    isCompleted
                      ? 'bg-emerald-600 text-white'
                      : isCurrent
                      ? 'bg-[#0E7A8B] text-white ring-4 ring-[#0E7A8B]/20'
                      : 'bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {isCompleted ? <Check className="h-4 w-4" /> : i + 1}
                </div>
                <span
                  className={`mt-2 text-xs font-medium ${
                    isCurrent ? 'font-semibold text-[#0E7A8B] dark:text-[#3FA7B6]' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {t(step.label)}
                </span>
              </div>
            );
          })}
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div
            className="h-1.5 rounded-full bg-[#0E7A8B] transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {children}
    </div>
  );
}
