'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { MarketingFooter, MarketingHeader } from '@/components/MarketingChrome';
import { getAppUrl } from '@/lib/app-url';

export default function RegisterPage() {
  const t = useTranslations('register');
  const [clinicName, setClinicName] = useState('');
  const [email, setEmail] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (clinicName.trim()) params.set('clinic', clinicName.trim());
    if (email.trim()) params.set('email', email.trim());
    const qs = params.toString();
    window.location.assign(`${getAppUrl('/register')}${qs ? `?${qs}` : ''}`);
  };

  return (
    <div className="flex min-h-screen flex-col">
      <MarketingHeader activePath="/register" />
      <main className="flex flex-1 items-center justify-center bg-[#FAFCFC] px-4 py-16">
        <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-7 sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">{t('title')}</h1>
          <p className="mt-2 text-sm text-[#475569]">{t('subtitle')}</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#0F172A]">
                {t('clinicName')}
              </label>
              <input
                type="text"
                required
                value={clinicName}
                onChange={(e) => setClinicName(e.target.value)}
                placeholder={t('clinicPlaceholder')}
                className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#0E7A8B]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#0F172A]">
                {t('email')}
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('emailPlaceholder')}
                className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#0E7A8B]"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-[#0E7A8B] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#095B69]"
            >
              {t('cta')}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-[#475569]">
            {t('haveAccount')}{' '}
            <Link href="/login" className="font-semibold text-[#0E7A8B] hover:underline">
              {t('login')}
            </Link>
          </p>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
