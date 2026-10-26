'use client';

/**
 * Switch application locale by updating the NEXT_LOCALE cookie
 * and reloading the page to apply RTL/LTR direction and new messages.
 */
export function switchLanguage(nextLocale: 'ar' | 'en') {
  if (typeof document !== 'undefined') {
    document.cookie = `NEXT_LOCALE=${nextLocale}; path=/; max-age=31536000; SameSite=Lax`;
    window.location.reload();
  }
}
