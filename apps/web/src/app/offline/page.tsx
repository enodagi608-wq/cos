'use client';

import Link from 'next/link';
import { useLocale } from 'next-intl';
import { RefreshCw, Search, WifiOff } from 'lucide-react';

export default function OfflinePage() {
  const locale = useLocale();
  const isAr = locale === 'ar';

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 dark:bg-slate-950">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0E7A8B]/10 text-[#0E7A8B] dark:bg-[#0E7A8B]/20 dark:text-[#3FA7B6]">
          <WifiOff className="h-7 w-7" aria-hidden="true" />
        </div>

        <h1 className="mt-5 text-xl font-bold text-slate-900 dark:text-white">
          {isAr ? 'أنت غير متصل بالإنترنت' : 'You are currently offline'}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          {isAr
            ? 'تعذر الاتصال بالخادم حالياً. أعد المحاولة عند عودة الاتصال لمزامنة المواعيد وسجلات العيادة.'
            : 'We cannot reach COS servers right now. Reconnect to sync your live appointments, patient records, and messages.'}
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0E7A8B] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0B5E6B]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>{isAr ? 'إعادة المحاولة' : 'Try again'}</span>
          </button>
          <Link
            href="/search"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>{isAr ? 'البحث عن عيادة' : 'Find a clinic'}</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
