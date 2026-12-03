'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { Menu, Search, LogIn, Globe, Moon, Sun, LayoutDashboard } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Link } from '@/lib/i18n/config';
import { useTheme } from '@/lib/theme';
import { switchLanguage } from '@/lib/i18n/switchLanguage';
import { useLocale, useTranslations } from 'next-intl';
import { usePlatformSettings } from '@/lib/usePlatformSettings';
import { PWAInstallButton } from '@/components/pwa/PWAInstallButton';

const MobileMenu = dynamic(() => import('@/components/public/MobileMenu'), { ssr: false });

export function PublicHeader() {
  const t = useTranslations('public');
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const { resolved, toggle } = useTheme();
  const platform = usePlatformSettings();
  const isDark = resolved === 'dark';

  useEffect(() => {
    setLogoError(false);
  }, [platform.logo_url]);

  const other = locale === 'ar' ? 'en' : 'ar';
  const brandLabel = platform.platform_name || t('brand') || 'COS';
  const showCustomLogo = Boolean(!logoError && platform.logo_url && platform.logo_url !== '/icon.svg');

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4">
        {/* Brand */}
        <Link href="/search" className="group flex items-center gap-2.5" aria-label={t('home')}>
          {showCustomLogo ? (
            <img
              src={platform.logo_url}
              alt={brandLabel}
              onError={() => setLogoError(true)}
              className="h-9 w-9 rounded-xl object-cover shadow-xs transition-transform group-hover:scale-105"
            />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0E7A8B] font-bold text-white shadow-xs transition-transform group-hover:scale-105">
              {brandLabel.charAt(0).toUpperCase()}
            </div>
          )}
          <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {brandLabel}
          </span>
        </Link>

        {/* Desktop nav + controls */}
        <nav className="flex items-center gap-2 md:gap-3" aria-label={t('mainNav')}>
          <Link
            href="/search"
            className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-[#0E7A8B]/5 hover:text-[#0E7A8B] dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-[#3FA7B6]"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t('searchClinics')}</span>
          </Link>

          <Link
            href="/patient/dashboard"
            className="hidden items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-[#0E7A8B]/5 hover:text-[#0E7A8B] md:flex dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-[#3FA7B6]"
          >
            <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
            <span>{t('patientDashboard')}</span>
          </Link>

          <PWAInstallButton compact />
          <LanguageButton locale={locale} other={other} />
          <ThemeButton isDark={isDark} toggle={toggle} />

          <Link
            href="/login"
            className="hidden items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0E7A8B] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#0B5E6B] sm:inline-flex"
          >
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('patient.signIn')}</span>
          </Link>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="sm:hidden"
            onClick={() => setOpen(true)}
            aria-label={t('openMenu')}
          >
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
      className="items-center gap-1.5 whitespace-nowrap px-2.5"
      aria-label={locale === 'ar' ? 'Switch to English' : 'Switch to Arabic'}
    >
      <Globe className="h-3.5 w-3.5" />
      <span className="text-xs font-medium">{locale === 'ar' ? 'EN' : 'العربية'}</span>
    </Button>
  );
}

function ThemeButton({ isDark, toggle }: { isDark: boolean; toggle: () => void }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={toggle}
      className="px-2.5"
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  );
}
