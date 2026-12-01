'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { CheckCircle2, Clock, Mail } from 'lucide-react';
import { MarketingFooter, MarketingHeader } from '@/components/MarketingChrome';

export default function ContactPage() {
  const t = useTranslations('contact');
  const [name, setName] = useState('');
  const [clinicName, setClinicName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          clinic_name: clinicName,
          email,
          phone,
          message,
        }),
      });
      const json = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(json?.message ?? t('errorGeneric'));
        return;
      }
      setSubmitted(true);
      setName('');
      setClinicName('');
      setEmail('');
      setPhone('');
      setMessage('');
    } catch {
      setError(t('errorGeneric'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <MarketingHeader activePath="/contact" />
      <main className="flex-1 bg-[#FAFCFC] py-16 sm:py-20">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#0E7A8B]">
              {t('eyebrow')}
            </p>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0F172A] sm:text-4xl">
              {t('title')}
            </h1>
            <p className="mt-4 text-base leading-relaxed text-[#475569]">{t('subtitle')}</p>

            <div className="mt-8 space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-6">
              <h2 className="text-sm font-bold text-[#0F172A]">{t('directTitle')}</h2>
              <div className="flex items-start gap-3 text-sm">
                <Mail className="mt-0.5 h-4 w-4 text-[#0E7A8B]" />
                <div>
                  <p className="text-xs font-medium text-[#64748B]">{t('directEmailLabel')}</p>
                  <a
                    href={`mailto:${t('directEmail')}`}
                    className="font-semibold text-[#0E7A8B] hover:underline"
                  >
                    {t('directEmail')}
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-3 text-sm">
                <Clock className="mt-0.5 h-4 w-4 text-[#0E7A8B]" />
                <div>
                  <p className="text-xs font-medium text-[#64748B]">{t('directHoursLabel')}</p>
                  <p className="text-[#334155]">{t('directHours')}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 sm:p-8">
              {submitted ? (
                <div className="py-8 text-center">
                  <CheckCircle2 className="mx-auto h-10 w-10 text-[#0E7A8B]" />
                  <h2 className="mt-4 text-xl font-bold text-[#0F172A]">{t('successTitle')}</h2>
                  <p className="mt-2 text-sm text-[#475569]">{t('successBody')}</p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-[#0F172A]">
                        {t('name')}
                      </label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={t('namePlaceholder')}
                        className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#0E7A8B]"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-[#0F172A]">
                        {t('clinicName')}
                      </label>
                      <input
                        type="text"
                        value={clinicName}
                        onChange={(e) => setClinicName(e.target.value)}
                        placeholder={t('clinicPlaceholder')}
                        className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#0E7A8B]"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-[#0F172A]">
                        {t('email')}
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={t('emailPlaceholder')}
                        className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#0E7A8B]"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-[#0F172A]">
                        {t('phone')}
                      </label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder={t('phonePlaceholder')}
                        className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#0E7A8B]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-[#0F172A]">
                      {t('message')}
                    </label>
                    <textarea
                      required
                      minLength={10}
                      rows={4}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder={t('messagePlaceholder')}
                      className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#0E7A8B]"
                    />
                  </div>
                  {error && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                      {error}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-[#0E7A8B] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#095B69] disabled:opacity-60"
                  >
                    {submitting ? t('submitting') : t('submit')}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
