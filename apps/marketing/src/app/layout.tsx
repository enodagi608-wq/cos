import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import './globals.css';
import LanguageToggle from './LanguageToggle';

export const metadata: Metadata = {
  title: 'COS — Clinic Operating System',
  description: 'Smart appointment scheduling and clinic management platform for modern clinics.',
};

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const locale = cookieStore.get('NEXT_LOCALE')?.value === 'ar' ? 'ar' : 'en';
  const dir = locale === 'ar' ? 'rtl' : 'ltr';

  return (
    <html lang={locale} dir={dir}>
      <body className="min-h-screen bg-white text-[#0F172A] antialiased">
        <LanguageToggle locale={locale} />
        {children}
      </body>
    </html>
  );
}