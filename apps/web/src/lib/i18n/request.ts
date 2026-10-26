import { getRequestConfig } from 'next-intl/server';
import { cookies } from 'next/headers';
import { routing } from './config';

export default getRequestConfig(async ({ requestLocale }) => {
  let locale = await requestLocale;
  if (!locale) {
    try {
      const cookieStore = await cookies();
      locale = cookieStore.get('NEXT_LOCALE')?.value;
    } catch {
      // In static generation or non-cookie contexts, fallback gracefully
    }
  }
  if (!locale || !routing.locales.includes(locale as 'ar' | 'en')) {
    locale = routing.defaultLocale;
  }

  const messages = locale === 'en'
    ? (await import('../../messages/en.json')).default
    : (await import('../../messages/ar.json')).default;

  return { locale, messages };
});

