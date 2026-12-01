'use client';

import { useTranslations } from 'next-intl';
import { Link } from '@/lib/i18n/config';
import { usePlatformSettings } from '@/lib/usePlatformSettings';

export function PublicFooter() {
  const t = useTranslations('public');
  const platform = usePlatformSettings();

  return (
    <footer className="border-t border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="flex flex-col items-center justify-center gap-2 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400" suppressHydrationWarning>
            {`© ${new Date().getFullYear()} ${platform.platform_name?.trim() || 'COS'}. All rights reserved.`}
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
