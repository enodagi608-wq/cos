'use client';

import { Button } from '@/components/ui/Button';
import { Drawer, Content } from 'vaul';
import { Link } from '@/lib/i18n/config';
import { switchLanguage } from '@/lib/i18n/switchLanguage';
import { useTranslations } from 'next-intl';
import { Search, LogIn, Globe, Moon, Sun, LayoutDashboard } from 'lucide-react';
import { PWAInstallButton } from '@/components/pwa/PWAInstallButton';

interface MobileMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  locale: string;
  isDark: boolean;
  toggle: () => void;
}

export default function MobileMenu({ open, onOpenChange, locale, isDark, toggle }: MobileMenuProps) {
  const t = useTranslations('public');
  const other = locale === 'ar' ? 'en' : 'ar';

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} modal>
      <Content className="w-[280px] border border-slate-200 bg-white p-0 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-4 py-4 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{t('menu')}</h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t('subtitle')}</p>
        </div>
        <div className="space-y-3 p-4">
          <Link
            href="/search"
            onClick={() => onOpenChange(false)}
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <Search className="h-4 w-4" />
            <span>{t('searchClinics')}</span>
          </Link>
          <Link
            href="/patient/dashboard"
            onClick={() => onOpenChange(false)}
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <LayoutDashboard className="h-4 w-4" />
            <span>{t('patientDashboard')}</span>
          </Link>
          <PWAInstallButton className="w-full justify-center py-2.5" />
          <hr className="border-slate-200 dark:border-slate-800" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t('appearance')}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={toggle}
              className="w-auto"
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              <span className="ms-2 text-xs font-medium">{isDark ? 'Light' : 'Dark'}</span>
            </Button>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t('language')}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => switchLanguage(other as 'ar' | 'en')}
              className="w-auto whitespace-nowrap px-2.5"
            >
              <Globe className="h-3.5 w-3.5" />
              <span className="ms-2 text-xs font-medium">{locale === 'ar' ? 'English' : 'العربية'}</span>
            </Button>
          </div>
        </div>
        <div className="border-t border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
          <Link
            href="/login"
            onClick={() => onOpenChange(false)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0E7A8B] px-3 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0B5E6B]"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>{t('patient.signIn')}</span>
          </Link>
        </div>
      </Content>
    </Drawer.Root>
  );
}
