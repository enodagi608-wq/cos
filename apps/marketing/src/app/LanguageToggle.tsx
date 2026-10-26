'use client';

import { useEffect } from 'react';
import { Globe } from 'lucide-react';

export default function LanguageToggle({ locale }: { locale: 'ar' | 'en' }) {
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }, [locale]);

  const toggle = () => {
    const next = locale === 'ar' ? 'en' : 'ar';
    document.cookie = `NEXT_LOCALE=${next}; path=/; max-age=31536000; samesite=strict`;
    window.location.reload();
  };

  return (
    <button
      onClick={toggle}
      className="fixed right-4 top-4 z-50 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#2563EB] shadow-sm hover:bg-[#F8FAFC]"
      aria-label="Toggle language"
      title={locale === 'ar' ? 'Switch to English' : 'اللغة العربية'}
    >
      <Globe className="h-4 w-4" />
    </button>
  );
}