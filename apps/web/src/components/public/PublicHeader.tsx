'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { Menu, Search, Stethoscope, User, Globe, Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Link } from '@/lib/i18n/config';
import { useTheme } from '@/lib/theme';
import { switchLanguage } from '@/lib/i18n/switchLanguage';
import { useLocale, useTranslations } from 'next-intl';

const MobileMenu = dynamic(() => import('@/components/public/MobileMenu'), { ssr: false });

export function PublicHeader() {
  const t = useTranslations('public');
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const { resolved, toggle } = useTheme();
  const isDark = resolved === 'dark';

  const other = locale === 'ar' ? 'en' : 'ar';

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/80 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/80">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
        {/* Brand */}
        <Link href="/search" className="flex items-center gap-2.5 group" aria-label={t('home')}>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-primary to-primary-dark font-bold text-white shadow-lg shadow-primary/25 transition-transform group-hover:scale-105">
            C
          </div>
          <div className="flex flex-col">
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {t('brand') || 'Clinic OS'}
            </span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-none">
              {t('tagline') || 'Verified healthcare directory'}
            </span>
          </div>
        </Link>

        {/* Desktop nav + controls */}
        <nav className="flex items-center gap-2 md:gap-3" aria-label={t('mainNav')}>
          <Link
            href="/search"
            className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-primary/5 hover:text-primary dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-slate-100"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t('searchClinics')}</span>
          </Link>

          <LanguageButton locale={locale} other={other} />
          <ThemeButton isDark={isDark} toggle={toggle} />

          <Link
            href="/patient/appointments"
            className="hidden items-center gap-1.5 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/10 dark:border-primary/50 dark:bg-primary/10 dark:text-primary dark:hover:bg-primary/20 sm:inline-flex"
          >
            <User className="h-3.5 w-3.5" />
            <span>{t('patientPortal')}</span>
          </Link>

          <Link
            href="/login"
            className="hidden items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-primary/20 transition-all hover:bg-primary-dark hover:shadow-md dark:bg-primary dark:hover:bg-primary-dark sm:inline-flex"
          >
            <Stethoscope className="h-3.5 w-3.5" />
            <span>{t('clinicLogin') || 'Staff Login'}</span>
          </Link>

          <Button type="button" variant="ghost" size="sm" className="md:hidden" onClick={() => setOpen(true)} aria-label={t('openMenu')}>
            <Menu className="h-5 w-5" />
          </Button>
        </nav>
      </div>

      <MobileMenu open={open} onOpenChange={setOpen} locale={locale} isDark={isDark} toggle={toggle} />
    </header>
  );
}

function LanguageButton({ locale, other }: { locale: string; other: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => switchLanguage(other as 'ar' | 'en')}
      className="items-center gap-2 whitespace-nowrap px-2.5"
      aria-label={locale === 'ar' ? 'Switch to English' : 'Switch to Arabic'}
    >
      <Globe className="h-3.5 w-3.5" />
      <span className="text-xs font-medium">{locale === 'ar' ? 'English' : '\u0627\u0644\u0639\u0631\u0628\u064a\u0629'}</span>
    </Button>
  );
}

function ThemeButton({ isDark, toggle }: { isDark: boolean; toggle: () => void }) {
  return (
    <Button type="button" variant="outline" size="sm" onClick={toggle} className="px-2.5" aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}>
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  );
}
