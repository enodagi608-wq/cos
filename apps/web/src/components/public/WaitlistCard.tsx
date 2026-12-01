'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { addDays, format } from 'date-fns';
import { BellRing, CheckCircle2, Loader2 } from 'lucide-react';

interface WaitlistCardProps {
  clinicSlug: string;
  doctorId: string;
  serviceId: string;
  serviceName: string;
}

export function WaitlistCard({ clinicSlug, doctorId, serviceId, serviceName }: WaitlistCardProps) {
  const t = useTranslations('public.waitlist');

  const tomorrow = useMemo(() => format(addDays(new Date(), 1), 'yyyy-MM-dd'), []);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [requestedDate, setRequestedDate] = useState(tomorrow);
  const [consentTreatment, setConsentTreatment] = useState(false);
  const [consentDataProcessing, setConsentDataProcessing] = useState(false);
  const [website, setWebsite] = useState('');
  const [company, setCompany] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim() || !phone.trim() || !requestedDate || !consentTreatment || !consentDataProcessing) {
      setError(t('errors.required'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const idempotencyKey = typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const res = await fetch('/api/public/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clinic_slug: clinicSlug,
          doctor_id: doctorId,
          service_id: serviceId,
          requested_date: requestedDate,
          patient: {
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            phone: phone.trim(),
            email: email.trim(),
            consent_for_treatment: consentTreatment,
            consent_for_data_processing: consentDataProcessing,
          },
          idempotency_key: idempotencyKey,
          website,
          company,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message ?? t('errors.joinFailed'));
        return;
      }
      setDone(true);
    } catch {
      setError(t('errors.joinFailed'));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <section className="rounded-2xl border border-emerald-500/30 bg-emerald-50/70 p-5 dark:border-emerald-500/30 dark:bg-emerald-950/30" aria-label={t('joined')}>
        <div className="flex items-center gap-3">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">{t('joined')}</p>
            <p className="mt-0.5 text-xs text-emerald-700 dark:text-emerald-300">{t('joinedHint')}</p>
          </div>
        </div>
      </section>
    );
  }

  const inputClass =
    'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E7A8B] focus:outline-none focus:ring-2 focus:ring-[#0E7A8B]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500';

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900" aria-label={t('title')}>
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
        <BellRing className="h-4 w-4 text-[#0E7A8B] dark:text-[#3FA7B6]" aria-hidden="true" /> {t('title')}
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t('hint', { service: serviceName })}</p>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="wl_first_name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('firstName')} *</label>
            <input
              id="wl_first_name"
              className={`${inputClass} mt-1`}
              value={firstName}
              onChange={e => setFirstName(e.target.value)}
              autoComplete="given-name"
            />
          </div>
          <div>
            <label htmlFor="wl_last_name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('lastName')} *</label>
            <input
              id="wl_last_name"
              className={`${inputClass} mt-1`}
              value={lastName}
              onChange={e => setLastName(e.target.value)}
              autoComplete="family-name"
            />
          </div>
        </div>
        <div>
          <label htmlFor="wl_phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('phone')} *</label>
          <input
            id="wl_phone"
            type="tel"
            dir="ltr"
            className={`${inputClass} mt-1`}
            value={phone}
            onChange={e => setPhone(e.target.value)}
            autoComplete="tel"
            placeholder="+966 5X XXX XXXX"
          />
        </div>
        <div>
          <label htmlFor="wl_email" className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('email')}</label>
          <input
            id="wl_email"
            type="email"
            dir="ltr"
            className={`${inputClass} mt-1`}
            value={email}
            onChange={e => setEmail(e.target.value)}
            autoComplete="email"
          />
        </div>
        <div>
          <label htmlFor="wl_date" className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('requestedDate')} *</label>
          <input
            id="wl_date"
            type="date"
            className={`${inputClass} mt-1`}
            value={requestedDate}
            onChange={e => setRequestedDate(e.target.value)}
          />
        </div>

        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
          <label className="flex items-start gap-3 text-sm text-slate-900 dark:text-slate-100">
            <input
              type="checkbox"
              checked={consentTreatment}
              onChange={e => setConsentTreatment(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0E7A8B] focus:ring-[#0E7A8B] dark:border-slate-700"
            />
            <span>{t('consentTreatment')}</span>
          </label>

          <label className="flex items-start gap-3 text-sm text-slate-900 dark:text-slate-100">
            <input
              type="checkbox"
              checked={consentDataProcessing}
              onChange={e => setConsentDataProcessing(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0E7A8B] focus:ring-[#0E7A8B] dark:border-slate-700"
            />
            <span>{t('consentDataProcessing')}</span>
          </label>
        </div>

        <div className="hidden" aria-hidden="true">
          <label htmlFor="wl_website">Website</label>
          <input id="wl_website" value={website} onChange={e => setWebsite(e.target.value)} autoComplete="off" />
          <label htmlFor="wl_company">Company</label>
          <input id="wl_company" value={company} onChange={e => setCompany(e.target.value)} autoComplete="off" />
        </div>

        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

        <button
          type="submit"
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0E7A8B] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#0B5E6B] disabled:opacity-60"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {t('join')}
        </button>
      </form>
    </section>
  );
}
