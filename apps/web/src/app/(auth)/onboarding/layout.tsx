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
  const supabase = createClient();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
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
      } catch (e) {
        // ignore
      } finally {
        setChecking(false);
      }
    };
    checkStatus();
  }, [router, supabase]);

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <div className="text-slate-500">Loading...</div>
      </div>
    );
  }

  const currentStep = steps.findIndex((s) => pathname.includes(s.key));
  const activeIndex = currentStep === -1 ? 0 : currentStep;
  const progress = ((activeIndex + 1) / steps.length) * 100;
  const activeLabel = steps[activeIndex] ? t(steps[activeIndex].label) : '';

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC]">
      <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12">
        <div className="mb-6 text-center">
          <span className="inline-block rounded-full bg-blue-100/80 px-3 py-1 text-xs font-semibold text-[#2563EB]">
            Clinic Setup
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
            {t('onboarding.title')}
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">{t('onboarding.subtitle')}</p>
        </div>

        {/* Mobile Step Header */}
        <div className="mb-6 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:hidden">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#0F172A]">
              Step {activeIndex + 1} of {steps.length}
            </span>
            <span className="font-medium text-[#2563EB]">{activeLabel}</span>
          </div>
          <div className="mt-2 h-2 rounded-full bg-[#E2E8F0]">
            <div
              className="h-2 rounded-full bg-[#2563EB] transition-all duration-300"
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
                        ? 'bg-[#2563EB] text-white ring-4 ring-blue-100'
                        : 'bg-[#E2E8F0] text-[#64748B]'
                    }`}
                  >
                    {isCompleted ? <Check className="h-4 w-4" /> : i + 1}
                  </div>
                  <span
                    className={`mt-2 text-xs font-medium ${
                      isCurrent ? 'font-semibold text-[#2563EB]' : 'text-[#64748B]'
                    }`}
                  >
                    {t(step.label)}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="mt-3 h-1.5 rounded-full bg-[#E2E8F0]">
            <div
              className="h-1.5 rounded-full bg-[#2563EB] transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        {children}
      </div>
    </div>
  );
}
