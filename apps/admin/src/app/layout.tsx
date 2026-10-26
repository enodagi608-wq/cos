import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import './globals.css';
import AdminLanguageProvider from './AdminLanguageProvider';

export const metadata: Metadata = {
  title: 'COS Admin — Clinic Operating System',
  description: 'SaaS administration panel for COS platform management.',
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const locale = cookieStore.get('ADMIN_LOCALE')?.value === 'ar' ? 'ar' : 'en';
  const dir = locale === 'ar' ? 'rtl' : 'ltr';

  return (
    <html lang={locale} dir={dir}>
      <body className="min-h-screen bg-[#0F172A] text-white antialiased">
        <AdminLanguageProvider locale={locale} dir={dir}>
          {children}
        </AdminLanguageProvider>
      </body>
    </html>
  );
}