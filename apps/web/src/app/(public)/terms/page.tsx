import { getLocale } from 'next-intl/server';
import { Link } from '@/lib/i18n/config';

export default async function TermsOfServicePage() {
  const locale = await getLocale();
  const isAr = locale === 'ar';

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="mb-8 space-y-2 border-b border-slate-200 pb-6 dark:border-slate-800">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#0E7A8B] dark:text-[#3FA7B6]">
          COS
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {isAr ? 'شروط الخدمة' : 'Terms of Service'}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {isAr ? 'آخر تحديث: 2026' : 'Last updated: 2026'}
        </p>
      </div>

      <div className="space-y-6 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {isAr ? '١. نطاق الاستخدام' : '1. Platform Usage'}
          </h2>
          <p>
            {isAr
              ? 'توفر منصة COS أدوات لإدارة العيادات والمواعيد والملفات الطبية والتواصل مع المرضى. تلتزم كل عيادة بالحفاظ على سرية بيانات اعتماد طاقمها وصحة المعلومات المقدمة.'
              : 'COS provides software tools for clinic scheduling, patient operations, and communication. Each clinic is responsible for managing staff credentials and maintaining accurate practitioner and service information.'}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {isAr ? '٢. حجز المواعيد والإلغاء' : '2. Appointments & Cancellations'}
          </h2>
          <p>
            {isAr
              ? 'يخضع تأكيد المواعيد وإعادة جدولتها أو إلغاؤها لسياسات العيادة المختارة وتوافر الأطباء الفعلي.'
              : 'Appointment confirmations, rescheduling, and cancellations are governed by the selected clinic policies and real-time practitioner availability.'}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {isAr ? '٣. الاشتراكات والفوترة' : '3. Subscriptions & Billing'}
          </h2>
          <p>
            {isAr
              ? 'تخضع خطط الاشتراك التجارية لشروط الفوترة الشهرية أو السنوية المختارة أثناء التسجيل أو من لوحة إعدادات الاشتراك.'
              : 'Commercial clinic subscriptions follow the monthly or yearly billing interval selected during onboarding or configured inside the Subscription portal.'}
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
