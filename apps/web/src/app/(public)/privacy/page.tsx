import { getLocale } from 'next-intl/server';
import { Link } from '@/lib/i18n/config';

export default async function PrivacyPolicyPage() {
  const locale = await getLocale();
  const isAr = locale === 'ar';

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="mb-8 space-y-2 border-b border-slate-200 pb-6 dark:border-slate-800">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#0E7A8B] dark:text-[#3FA7B6]">
          COS
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {isAr ? 'سياسة الخصوصية' : 'Privacy Policy'}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {isAr ? 'آخر تحديث: 2026' : 'Last updated: 2026'}
        </p>
      </div>

      <div className="space-y-6 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {isAr ? '١. البيانات التي نجمعها' : '1. Information We Collect'}
          </h2>
          <p>
            {isAr
              ? 'يجمع نظام تشغيل العيادات (COS) معلومات العيادات والممارسين الصحيين وبيانات حجز المرضى الضرورية فقط لتنسيق المواعيد والتواصل الطبي وإدارة العمليات السريرية.'
              : 'COS (Clinic Operating System) collects clinic operational details, practitioner profiles, and patient booking details strictly required to schedule appointments, send appointment reminders, and coordinate care.'}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {isAr ? '٢. عزل البيانات وأمنها' : '2. Tenant Isolation & Security'}
          </h2>
          <p>
            {isAr
              ? 'تُعزل بيانات كل عيادة بالكامل على مستوى قاعدة البيانات عبر سياسات الأمان على مستوى الصفوف (RLS)، كما تُسجّل عمليات الوصول إلى السجلات الحساسة في سجل تدقيق غير قابل للتعديل.'
              : 'Every clinic tenant is strictly isolated at the PostgreSQL database layer using Row-Level Security (RLS). All sensitive patient record access is logged in an immutable audit log.'}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {isAr ? '٣. حقوق المرضى وطلبات الحذف' : '3. Patient Rights & Data Deletion'}
          </h2>
          <p>
            {isAr
              ? 'يمكن للمرضى تحديث تفضيلات التواصل الخاصة بهم أو تقديم طلب حذف البيانات مباشرة من بوابة المريض في أي وقت.'
              : 'Patients can update their communication preferences or submit a data deletion request directly from the patient portal settings page at any time.'}
          </p>
        </section>
      </div>

      <div className="mt-10 border-t border-slate-200 pt-6 dark:border-slate-800">
        <Link href="/search" className="text-sm font-medium text-[#0E7A8B] hover:underline dark:text-[#3FA7B6]">
          {isAr ? 'العودة إلى البحث عن العيادات' : 'Back to clinic directory'}
        </Link>
      </div>
    </div>
  );
}
