'use client';

import { Button } from '@/components/ui/Button';
import { Drawer, Content } from 'vaul';
import { Link } from '@/lib/i18n/config';
import { switchLanguage } from '@/lib/i18n/switchLanguage';
import { useTranslations } from 'next-intl';
import { Search, User, Globe, Moon, Sun } from 'lucide-react';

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
      <Content className="bg-surface border border-border p-0 w-[280px] dark:bg-slate-900 dark:border-slate-800 shadow-xl">
        <div className="pb-4 border-b border-border">
          <h3 className="text-slate-900 dark:text-slate-100 font-semibold text-base">{t('menu')}</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t('subtitle')}</p>
        </div>
        <div className="p-4 space-y-3">
          <DrawerItem icon={<Search className="h-4 w-4" />} label={t('searchClinics')} href="/search" />
          <DrawerItem icon={<User className="h-4 w-4" />} label={t('patientPortal')} href="/patient/appointments" />
          <hr className="border-border" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              {t('appearance')}
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={toggle} className="w-auto" aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}>
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              <span className="ml-2 text-xs font-medium">{isDark ? 'Light' : 'Dark'}</span>
            </Button>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              {t('language')}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={() => switchLanguage(other as 'ar' | 'en')} className="w-auto whitespace-nowrap px-2">
              <Globe className="h-3.5 w-3.5" />
              <span className="ml-2 text-xs font-medium">{locale === 'ar' ? 'English' : '\u0627\u0644\u0639\u0631\u0628\u064a\u0629'}</span>
            </Button>
          </div>
        </div>
        <div className="border-t border-border bg-surface/50 p-4 dark:bg-slate-900/50 dark:border-slate-800">
          <Link
            href="/login"
            className="block w-full text-center rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/10 dark:border-primary/50 dark:bg-primary/10 dark:text-primary"
          >
            {t('staffLogin')}
          </Link>
        </div>
      </Content>
    </Drawer.Root>
  );
}

function DrawerItem({ icon, label, href }: { icon: React.ReactNode; label: string; href: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100">
      {icon}
      <span>{label}</span>
    </Link>
  );
}
