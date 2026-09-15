import { useTranslations } from 'next-intl';

export function PublicFooter() {
  const t = useTranslations('public');

  return (
    <footer className="border-t border-[#E2E8F0] bg-[#F8FAFC]">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-6 text-sm text-[#64748B] sm:flex-row">
        <span>© {new Date().getFullYear()} {t('brand')}</span>
        <span>{t('footerTagline')}</span>
      </div>
    </footer>
  );
}
