export const RTL_LANGUAGES = ['ar'];

export function isRTL(locale: string): boolean {
  return RTL_LANGUAGES.includes(locale);
}

export function getDirection(locale: string): 'rtl' | 'ltr' {
  return isRTL(locale) ? 'rtl' : 'ltr';
}
