'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/lib/i18n/config';
import { usePlatformSettings } from '@/lib/usePlatformSettings';

export function PublicFooter() {
  const t = useTranslations('public');
  const platform = usePlatformSettings();
  const [year, setYear] = useState<number | null>(null);

  useEffect(() => {
    setYear(new Date().getFullYear());
  }, []);

  const brandName = platform.platform_name?.trim() || 'COS';

  return (
    <footer className="border-t border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="flex min-h-12 flex-col items-center justify-center gap-2 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400" suppressHydrationWarning>
            {year ? `© ${year} ${brandName}. All rights reserved.` : `© ${brandName}. All rights reserved.`}
          </p>
          <div className="flex items-center gap-6 text-sm text-slate-500 dark:text-slate-400">
            <Link href="/privacy" className="hover:text-primary transition-colors">
              {t('privacy') || 'Privacy policy'}
            </Link>
            <Link href="/terms" className="hover:text-primary transition-colors">
              {t('terms') || 'Terms of service'}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
