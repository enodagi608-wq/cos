'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Check } from 'lucide-react';
import { MarketingFooter, MarketingHeader } from '@/components/MarketingChrome';
import { getAppUrl } from '@/lib/app-url';

interface PricingTier {
  slug: 'starter' | 'professional' | 'enterprise';
  monthlyPrice: number;
  yearlyPrice: number;
  popular?: boolean;
}

const TIERS: PricingTier[] = [
  { slug: 'starter', monthlyPrice: 29, yearlyPrice: 290 },
  { slug: 'professional', monthlyPrice: 79, yearlyPrice: 790, popular: true },
  { slug: 'enterprise', monthlyPrice: 199, yearlyPrice: 1990 },
];

export default function PricingPage() {
  const t = useTranslations('pricing');
  const [interval, setInterval] = useState<'monthly' | 'yearly'>('monthly');

  return (
    <div className="flex min-h-screen flex-col">
      <MarketingHeader activePath="/pricing" />
      <main className="flex-1 bg-[#FAFCFC] py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#0E7A8B]">
              {t('eyebrow')}
            </p>
            <h1 className="mt-3 text-4xl font-extrabold tracking-tight text-[#0F172A] sm:text-5xl">
              {t('title')}
            </h1>
            <p className="mt-4 text-base text-[#475569] sm:text-lg">{t('subtitle')}</p>

            <div className="mt-8 inline-flex items-center rounded-xl border border-[#E2E8F0] bg-white p-1">
              <button
                type="button"
                onClick={() => setInterval('monthly')}
                className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                  interval === 'monthly'
                    ? 'bg-[#0E7A8B] text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {t('monthly')}
              </button>
              <button
                type="button"
                onClick={() => setInterval('yearly')}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                  interval === 'yearly'
                    ? 'bg-[#0E7A8B] text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <span>{t('yearly')}</span>
                <span
                  className={`text-xs ${
                    interval === 'yearly' ? 'text-white/90' : 'text-[#0E7A8B]'
                  }`}
                >
                  ({t('saveLabel')})
                </span>
              </button>
            </div>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {TIERS.map((tier) => {
              const price = interval === 'monthly' ? tier.monthlyPrice : tier.yearlyPrice;
              const unit = interval === 'monthly' ? t('perMonth') : t('perYear');
              const ctaHref = getAppUrl(`/register?plan=${tier.slug}&interval=${interval}`);

              return (
                <div
                  key={tier.slug}
                  className={`flex flex-col rounded-2xl border bg-white p-7 ${
                    tier.popular ? 'border-2 border-[#0E7A8B] shadow-sm' : 'border-[#E2E8F0]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xl font-bold text-[#0F172A]">
                      {t(`tiers.${tier.slug}.name`)}
                    </h2>
                    {tier.popular && (
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#0E7A8B]">
                        {t('popular')}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-[#475569]">
                    {t(`tiers.${tier.slug}.description`)}
                  </p>
                  <div className="mt-6 flex items-baseline gap-1">
                    <span className="text-4xl font-extrabold tracking-tight tabular-nums text-[#0F172A]">
                      ${price}
                    </span>
                    <span className="text-sm font-medium text-[#64748B]">{unit}</span>
                  </div>

                  <ul className="mt-6 flex-1 space-y-3 border-t border-[#E2E8F0] pt-6 text-sm text-[#334155]">
                    {(['f1', 'f2', 'f3', 'f4'] as const).map((fk) => (
                      <li key={fk} className="flex items-start gap-2.5">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0E7A8B]" />
                        <span>{t(`tiers.${tier.slug}.features.${fk}`)}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-8 space-y-2.5">
                    <a
                      href={ctaHref}
                      className={`block w-full rounded-xl px-4 py-3 text-center text-sm font-semibold transition-colors ${
                        tier.popular
                          ? 'bg-[#0E7A8B] text-white hover:bg-[#095B69]'
                          : 'bg-[#0F172A] text-white hover:bg-[#1E293B]'
                      }`}
                    >
                      {t('cta')}
                    </a>
                    {tier.slug === 'enterprise' && (
                      <Link
                        href="/contact"
                        className="block w-full rounded-xl border border-[#CBD5E1] px-4 py-2.5 text-center text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
                      >
                        {t('contactCta')}
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
