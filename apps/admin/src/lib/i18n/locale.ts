import { cookies } from 'next/headers';

export type AdminLocale = 'ar' | 'en';

export async function getAdminLocale(): Promise<AdminLocale> {
  try {
    const cookieStore = await cookies();
    const value = cookieStore.get('ADMIN_LOCALE')?.value;
    if (value === 'ar' || value === 'en') return value;
  } catch {
    // static generation fallback
  }
  return 'en';
}

export function isRtl(locale: AdminLocale): boolean {
  return locale === 'ar';
}

export function flipDir(locale: AdminLocale): 'ltr' | 'rtl' {
  return isRtl(locale) ? 'rtl' : 'ltr';
}