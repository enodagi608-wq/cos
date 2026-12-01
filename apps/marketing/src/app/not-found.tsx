import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { MarketingFooter, MarketingHeader } from '@/components/MarketingChrome';

export default async function NotFound() {
  const t = await getTranslations('notFound');

  return (
    <div className="flex min-h-screen flex-col">
      <MarketingHeader />
      <main className="flex flex-1 flex-col items-center justify-center bg-[#FAFCFC] px-6 py-16 text-center">
        <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0E7A8B] text-xl font-bold text-white">
          COS
        </div>
        <h1 className="text-3xl font-bold text-[#0F172A] sm:text-4xl">{t('title')}</h1>
        <p className="mt-3 max-w-md text-sm text-[#475569] sm:text-base">{t('description')}</p>
        <Link
          href="/"
          className="mt-8 inline-flex rounded-xl bg-[#0E7A8B] px-6 py-3 text-sm font-semibold text-white hover:bg-[#095B69]"
        >
          {t('cta')}
        </Link>
      </main>
      <MarketingFooter />
    </div>
  );
}
