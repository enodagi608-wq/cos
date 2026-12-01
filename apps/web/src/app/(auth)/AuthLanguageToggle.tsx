'use client';

import { useLocale } from 'next-intl';
import { Globe } from 'lucide-react';
import { switchLanguage } from '@/lib/i18n/switchLanguage';

export function AuthLanguageToggle() {
  const locale = useLocale();
  const nextLocale = locale === 'ar' ? 'en' : 'ar';

  return (
    <button
      type="button"
      onClick={() => switchLanguage(nextLocale)}
      className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 shadow-xs transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
      title={locale === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'}
    >
      <Globe className="h-3.5 w-3.5 text-[#0E7A8B] dark:text-[#3FA7B6]" />
      <span>{locale === 'ar' ? 'English' : 'العربية'}</span>
    </button>
  );
}
