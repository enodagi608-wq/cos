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
      className="flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#475569] shadow-xs transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A]"
      title={locale === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'}
    >
      <Globe className="h-3.5 w-3.5 text-[#2563EB]" />
      <span>{locale === 'ar' ? 'English' : 'العربية'}</span>
    </button>
  );
}
