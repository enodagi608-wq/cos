'use client';

import { useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import { Search } from 'lucide-react';
import { Link, usePathname } from '@/lib/i18n/config';

export function PublicHeader() {
  const t = useTranslations('public');
  const params = useParams<{ locale?: string }>();
  const pathname = usePathname();

  const otherLocale = params.locale === 'ar' ? 'en' : 'ar';
  const toggleHref = pathname.replace(/^\/(ar|en)/, `/${otherLocale}`) || `/${otherLocale}`;

  return (
    <header className="sticky top-0 z-40 border-b border-[#E2E8F0] bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/search" className="flex items-center gap-2" aria-label={t('home')}>
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2563EB] text-sm font-bold text-white">
            C
          </span>
          <span className="hidden text-base font-semibold sm:block">{t('brand')}</span>
        </Link>

        <nav className="flex items-center gap-2 sm:gap-4" aria-label={t('mainNav')}>
          <Link
            href="/search"
            className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t('searchClinics')}</span>
          </Link>
          <Link
            href={toggleHref}
            className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm font-medium text-[#475569] transition-colors hover:bg-[#F8FAFC]"
            aria-label={t('switchLanguage', { locale: otherLocale === 'ar' ? 'العربية' : 'English' })}
          >
            {otherLocale === 'ar' ? 'عربي' : 'EN'}
          </Link>
          <Link
            href="/patient/appointments"
            className="rounded-xl bg-[#2563EB] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1D4ED8]"
          >
            {t('patientPortal')}
          </Link>
        </nav>
      </div>
    </header>
  );
}
