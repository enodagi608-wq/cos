import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import {
  ArrowRight,
  CalendarCheck,
  Clock,
  MessageSquare,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { MarketingFooter, MarketingHeader } from '@/components/MarketingChrome';

export default async function HomePage() {
  const hero = await getTranslations('hero');
  const pillars = await getTranslations('pillars');
  const workflow = await getTranslations('workflow');

  const corePillars = [
    { key: 'scheduling', icon: CalendarCheck, span: 'md:col-span-2' },
    { key: 'doctor', icon: Stethoscope, span: '' },
    { key: 'communication', icon: MessageSquare, span: '' },
    { key: 'security', icon: ShieldCheck, span: 'md:col-span-2' },
  ] as const;

  const schedulePreview = [
    { time: '09:30', patient: 'Sara Al-Masri', service: 'Follow-up ECG', status: hero('previewStatuses.inProgress'), tone: 'bg-[#0E7A8B]/10 text-[#0E7A8B]' },
    { time: '10:00', patient: 'Omar Haddad', service: 'Initial Consultation', status: hero('previewStatuses.checkedIn'), tone: 'bg-amber-50 text-amber-800' },
    { time: '10:30', patient: 'Nadia Farouk', service: 'Echo Screening', status: hero('previewStatuses.confirmed'), tone: 'bg-slate-100 text-slate-700' },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#FAFCFC]">
      <MarketingHeader activePath="/" />

      <main className="flex-1">
        <section className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
          <div className="lg:col-span-7">
            <h1 className="text-4xl font-extrabold tracking-tight text-[#0F172A] sm:text-5xl lg:text-[3.25rem] lg:leading-[1.12]">
              {hero('title')}
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#475569] sm:text-lg">
              {hero('subtitle')}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                href="/register"
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-[#0E7A8B] px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#095B69]"
              >
                <span>{hero('ctaPrimary')}</span>
                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center whitespace-nowrap rounded-xl border border-[#CBD5E1] bg-white px-6 py-3.5 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC]"
              >
                {hero('ctaSecondary')}
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
                <div>
                  <p className="text-sm font-bold text-[#0F172A]">{hero('previewTitle')}</p>
                  <p className="mt-0.5 text-xs text-[#64748B]">{hero('previewDoctor')}</p>
                </div>
                <Clock className="h-4 w-4 text-[#0E7A8B]" />
              </div>
              <div className="mt-4 space-y-2.5">
                {schedulePreview.map((slot) => (
                  <div
                    key={slot.time}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#FAFCFC] px-3.5 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[#0E7A8B]">
                        {slot.time}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#0F172A]">{slot.patient}</p>
                        <p className="truncate text-xs text-[#64748B]">{slot.service}</p>
                      </div>
                    </div>
                    <span className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-medium ${slot.tone}`}>
                      {slot.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="border-t border-[#E2E8F0] bg-white py-14 sm:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
                {pillars('heading')}
              </h2>
              <p className="mt-2.5 text-base text-[#475569]">{pillars('subheading')}</p>
            </div>
            <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
              {corePillars.map(({ key, icon: Icon, span }) => (
                <div
                  key={key}
                  className={`rounded-2xl border border-[#E2E8F0] bg-[#FAFCFC] p-6 transition-colors hover:border-[#0E7A8B]/40 ${span}`}
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0E7A8B]/10 text-[#0E7A8B]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-[#0F172A]">
                    {pillars(`items.${key}.title`)}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                    {pillars(`items.${key}.description`)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-[#E2E8F0] bg-[#FAFCFC] py-14 sm:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
              {workflow('heading')}
            </h2>
            <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
              {(['book', 'checkin', 'consult'] as const).map((stepKey) => (
                <div key={stepKey} className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
                  <span className="font-mono text-sm font-bold tabular-nums text-[#0E7A8B]">
                    {workflow(`steps.${stepKey}.step`)}
                  </span>
                  <h3 className="mt-3 text-lg font-bold text-[#0F172A]">
                    {workflow(`steps.${stepKey}.title`)}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                    {workflow(`steps.${stepKey}.description`)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
