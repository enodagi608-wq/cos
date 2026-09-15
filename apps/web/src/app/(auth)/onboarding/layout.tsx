'use client';

import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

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
  const t = useTranslations();

  const currentStep = steps.findIndex((s) => pathname.includes(s.key));
  const progress = ((currentStep + 1) / steps.length) * 100;

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC]">
      <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-12">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold text-[#0F172A]">{t('onboarding.title')}</h1>
          <p className="mt-1 text-sm text-[#64748B]">{t('onboarding.subtitle')}</p>
        </div>

        <div className="mb-8">
          <div className="flex items-center justify-between">
            {steps.map((step, i) => (
              <div key={step.key} className="flex flex-col items-center">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-medium ${
                    i <= currentStep
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-[#E2E8F0] text-[#64748B]'
                  }`}
                >
                  {i + 1}
                </div>
                <span className="mt-1 text-xs text-[#64748B]">{t(step.label)}</span>
              </div>
            ))}
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-[#E2E8F0]">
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
