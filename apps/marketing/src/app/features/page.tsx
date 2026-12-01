import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import {
  ArrowRight,
  CalendarClock,
  CreditCard,
  Lock,
  MessageSquare,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import { MarketingFooter, MarketingHeader } from '@/components/MarketingChrome';

export default async function FeaturesPage() {
  const t = await getTranslations('features');

  const groups = [
    { key: 'scheduling', icon: CalendarClock },
    { key: 'operations', icon: Stethoscope },
    { key: 'patients', icon: UserCheck },
    { key: 'messaging', icon: MessageSquare },
    { key: 'billing', icon: CreditCard },
    { key: 'governance', icon: Lock },
  ] as const;

  return (
    <div className="flex min-h-screen flex-col">
      <MarketingHeader activePath="/features" />
      <main className="flex-1 bg-[#FAFCFC] py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#0E7A8B]">
              {t('eyebrow')}
            </p>
            <h1 className="mt-3 text-4xl font-extrabold tracking-tight text-[#0F172A] sm:text-5xl">
              {t('title')}
            </h1>
            <p className="mt-4 text-lg text-[#475569]">{t('subtitle')}</p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {groups.map(({ key, icon: Icon }) => (
              <div key={key} className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0E7A8B]/10 text-[#0E7A8B]">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-4 text-xl font-bold text-[#0F172A]">
                  {t(`groups.${key}.title`)}
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-[#475569]">
                  {t(`groups.${key}.description`)}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-14 flex flex-wrap items-center gap-4">
            <Link
              href="/pricing"
              className="inline-flex items-center gap-2 rounded-xl bg-[#0E7A8B] px-6 py-3 text-sm font-semibold text-white hover:bg-[#095B69]"
            >
              <span>{t('cta')}</span>
              <ArrowRight className="h-4 w-4 rtl:rotate-180" />
            </Link>
          </div>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
