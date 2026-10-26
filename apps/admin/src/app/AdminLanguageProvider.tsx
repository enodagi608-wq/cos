'use client';

import { createContext, useContext, ReactNode } from 'react';

export type AdminLocale = 'ar' | 'en';

interface AdminLanguageContext {
  locale: AdminLocale;
  dir: 'ltr' | 'rtl';
  t: (key: string) => string;
  setLocale: (locale: AdminLocale) => void;
}

const AdminLanguageContext = createContext<AdminLanguageContext>({
  locale: 'en',
  dir: 'ltr',
  t: (key) => key,
  setLocale: () => {},
});

export function useAdminLanguage() {
  return useContext(AdminLanguageContext);
}

const dictionaries: Record<AdminLocale, Record<string, string>> = {
  en: {
    'shell.overview': 'Overview',
    'shell.clinics': 'Clinics',
    'shell.plans': 'Plans',
    'shell.subscriptions': 'Subscriptions',
    'shell.payments': 'Payments',
    'shell.usage': 'Usage',
    'shell.announcements': 'Announcements',
    'shell.support': 'Support',
    'shell.system': 'System',
    'shell.flags': 'Feature Flags',
    'shell.signOut': 'Sign out',
    'shell.search': 'Search…',
    'shell.admin': 'Admin',
    'shell.platform': 'Platform',
    'common.save': 'Save',
    'common.cancel': 'Cancel',
    'common.delete': 'Delete',
    'common.edit': 'Edit',
    'common.create': 'Create',
    'common.close': 'Close',
    'common.back': 'Back',
    'common.next': 'Next',
    'common.previous': 'Previous',
    'common.apply': 'Apply',
    'common.reset': 'Reset',
    'common.loading': 'Loading…',
    'common.error': 'Error',
    'common.success': 'Success',
    'common.empty': 'No data yet.',
    'common.actions': 'Actions',
    'common.name': 'Name',
    'common.email': 'Email',
    'common.phone': 'Phone',
    'common.status': 'Status',
    'common.active': 'Active',
    'common.inactive': 'Inactive',
    'common.suspended': 'Suspended',
    'common.trial': 'Trial',
    'common.published': 'Published',
    'common.draft': 'Draft',
    'common.yes': 'Yes',
    'common.no': 'No',
    'common.en': 'English',
    'common.ar': 'Arabic',
    'common.language': 'Language',
    'dashboard.mrr': 'MRR',
    'dashboard.arr': 'ARR',
    'dashboard.collected': 'Collected',
    'dashboard.active': 'Active',
    'dashboard.trials': 'Trials',
    'dashboard.health': 'Platform health',
    'dashboard.revenue': 'Revenue',
    'dashboard.events': 'Recent events',
  },
  ar: {
    'shell.overview': 'نظرة عامة',
    'shell.clinics': 'العيادات',
    'shell.plans': 'الخطط',
    'shell.subscriptions': 'الاشtraكات',
    'shell.payments': 'المدفوعات',
    'shell.usage': 'الاستخدام',
    'shell.announcements': 'ال Allies',
    'shell.support': 'الدعم',
    'shell.system': 'النظام',
    'shell.flags': ' unins',
    'shell.signOut': 'تسجيل الخروج',
    'shell.search': 'بحث…',
    'shell.admin': ' administer',
    'shell.platform': 'المنصة',
    'common.save': 'حفظ',
    'common.cancel': 'إلغاء',
    'common.delete': 'حذف',
    'common.edit': 'تعديل',
    'common.create': 'ipur',
    'common.close': 'إغلاق',
    'common.back': 'الرجوع',
    'common.next': 'التالي',
    'common.previous': 'السابق',
    'common.apply': 'تطبيق',
    'common.reset': 'إعادة تعيين',
    'common.loading': 'جاري التحميل…',
    'common.error': ' خطأ',
    'common.success': 'نجاح',
    'common.empty': 'لا توجد بيانات بعد.',
    'common.actions': 'ال actions',
    'common.name': 'الاسم',
    'common.email': 'البريد الإلكتروني',
    'common.phone': 'الهاتف',
    'common.status': 'الحالة',
    'common.active': '/function',
    'common.inactive': 'غير نشط',
    'common.suspended': 'معلق',
    'common.trial': 'تجريبي',
    'common.published': 'منشور',
    'common.draft': 'مسودة',
    'common.yes': 'نعم',
    'common.no': 'لا',
    'common.en': 'English',
    'common.ar': 'Arabic',
    'common.language': 'اللغة',
    'dashboard.mrr': 'MRR',
    'dashboard.arr': 'ARR',
    'dashboard.collected': 'المagnitude',
    'dashboard.active': 'function',
    'dashboard.trials': 'تجريبية',
    'dashboard.health': 'صحة المنصة',
    'dashboard.revenue': 'الإيرادات',
    'dashboard.events': 'الأحداث الأخيرة',
  },
};

export default function AdminLanguageProvider({
  locale,
  dir,
  children,
}: {
  locale: AdminLocale;
  dir: 'ltr' | 'rtl';
  children: ReactNode;
}) {
  const dict = dictionaries[locale] ?? dictionaries.en;
  const t = (key: string) => dict[key] ?? key;

  const setLocale = (next: AdminLocale) => {
    document.cookie = `ADMIN_LOCALE=${next}; path=/; max-age=31536000; samesite=strict`;
    window.location.reload();
  };

  return (
    <AdminLanguageContext.Provider value={{ locale, dir, t, setLocale }}>
      <div dir={dir} className={locale === 'ar' ? 'font-arabic' : ''}>
        {children}
      </div>
    </AdminLanguageContext.Provider>
  );
}