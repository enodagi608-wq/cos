import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { Plus_Jakarta_Sans, Cairo, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import COSNextIntlClientProvider from './NextIntlClientProvider';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const cairo = Cairo({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-cairo',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'COS — Clinic Operating System',
  description:
    'Multi-tenant clinic scheduling, live reception queues, doctor workspaces, and bilingual patient communication.',
};

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const locale = cookieStore.get('NEXT_LOCALE')?.value === 'ar' ? 'ar' : 'en';
  const dir = locale === 'ar' ? 'rtl' : 'ltr';
  const messages =
    locale === 'ar'
      ? (await import('../messages/ar.json')).default
      : (await import('../messages/en.json')).default;

  return (
    <html
      lang={locale}
      dir={dir}
      className={`${plusJakarta.variable} ${cairo.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen overflow-x-hidden bg-[#FAFCFC] text-[#0F172A] antialiased">
        <COSNextIntlClientProvider locale={locale} messages={messages}>
          {children}
        </COSNextIntlClientProvider>
      </body>
    </html>
  );
}
