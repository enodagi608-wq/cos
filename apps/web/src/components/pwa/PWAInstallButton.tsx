'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Download, Share, PlusSquare, Smartphone } from 'lucide-react';
import { usePWAInstall } from '@/lib/pwa/usePWAInstall';
import { Modal } from '@/components/ui/Modal';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export function PWAInstallButton({ compact = false, className = '' }: PWAInstallButtonProps) {
  const t = useTranslations('pwa');
  const { canPrompt, isIOS, isInstalled, promptInstall } = usePWAInstall();
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  if (isInstalled || (!canPrompt && !isIOS)) {
    return null;
  }

  const handleClick = async () => {
    if (canPrompt) {
      await promptInstall();
      return;
    }
    if (isIOS) {
      setIosGuideOpen(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label={t('installApp')}
        title={t('installApp')}
        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#0E7A8B]/30 bg-[#0E7A8B]/5 px-2.5 py-1.5 text-xs font-semibold text-[#0E7A8B] transition-colors hover:bg-[#0E7A8B]/10 dark:border-[#3FA7B6]/30 dark:bg-[#0E7A8B]/15 dark:text-[#3FA7B6] dark:hover:bg-[#0E7A8B]/25 ${className}`}
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className={compact ? 'hidden md:inline' : ''}>{t('installApp')}</span>
      </button>

      <Modal open={iosGuideOpen} onOpenChange={setIosGuideOpen} title={t('iosTitle')}>
        <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300">
          <p>{t('iosSubtitle')}</p>
          <ol className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60">
            <li className="flex items-start gap-2.5">
              <Share className="mt-0.5 h-4 w-4 shrink-0 text-[#0E7A8B] dark:text-[#3FA7B6]" />
              <span>{t('iosStep1')}</span>
            </li>
            <li className="flex items-start gap-2.5">
              <PlusSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#0E7A8B] dark:text-[#3FA7B6]" />
              <span>{t('iosStep2')}</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#0E7A8B] dark:text-[#3FA7B6]" />
              <span>{t('iosStep3')}</span>
            </li>
          </ol>
        </div>
      </Modal>
    </>
  );
}
