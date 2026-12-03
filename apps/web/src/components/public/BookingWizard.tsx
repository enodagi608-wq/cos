'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, CalendarDays, Check, Loader2, Sparkles, Star } from 'lucide-react';
import { addDays, format } from 'date-fns';
import { publicPatientInfoSchema } from '@/lib/validators/public-booking';

export interface WizardService {
  id: string;
  name: string;
  duration_minutes: number;
  price: number | null;
}

export interface WizardDoctor {
  id: string;
  name: string;
  photo_url: string | null;
  specialty: { id: string; name: string } | null;
  languages: string[];
}

interface Slot {
  start_time: string;
  end_time: string;
}

interface BookingWizardProps {
  clinicSlug: string;
  initialSpecialtyId?: string;
  initialDoctorId?: string;
  initialServiceId?: string;
  initialUrgency?: 'routine' | 'priority' | 'urgent';
  initialSuggestedDuration?: number;
  initialNotes?: string;
}

type StepKey = 'specialty' | 'doctor' | 'service' | 'date' | 'patient' | 'review';

const STEPS: StepKey[] = ['specialty', 'doctor', 'service', 'date', 'patient', 'review'];

function trackEvent(clinicSlug: string, eventType: string, data: Record<string, string> = {}) {
  void fetch('/api/public/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clinic_slug: clinicSlug, event_type: eventType, event_data: data }),
  }).catch(() => undefined);
}

export function BookingWizard({
  clinicSlug,
  initialSpecialtyId,
  initialDoctorId,
  initialServiceId,
  initialUrgency,
  initialSuggestedDuration,
  initialNotes,
}: BookingWizardProps) {
  const t = useTranslations('public.wizard');
  const router = useRouter();

  const initialCombinedNotes = useMemo(() => {
    const parts: string[] = [];
    if (initialUrgency || initialSuggestedDuration) {
      parts.push(
        `[AI Triage: ${(initialUrgency ?? 'routine').toUpperCase()}${
          initialSuggestedDuration ? ` · Suggested ${initialSuggestedDuration}m` : ''
        }]`,
      );
    }
    if (initialNotes) parts.push(initialNotes);
    return parts.join(' ').trim();
  }, [initialUrgency, initialSuggestedDuration, initialNotes]);

  const [stepIndex, setStepIndex] = useState(0);
  const [specialties, setSpecialties] = useState<{ id: string; name: string }[]>([]);
  const [doctors, setDoctors] = useState<WizardDoctor[]>([]);
  const [doctorServices, setDoctorServices] = useState<WizardService[]>([]);
  const [specialtyId, setSpecialtyId] = useState<string | null>(initialSpecialtyId ?? null);
  const [doctorId, setDoctorId] = useState<string | null>(initialDoctorId ?? null);
  const [serviceId, setServiceId] = useState<string | null>(initialServiceId ?? null);
  const [date, setDate] = useState<string | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotError, setSlotError] = useState('');
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);

  const [form, setForm] = useState({
    first_name: '',
    last_name: '',
    phone: '',
    email: '',
    notes: initialCombinedNotes,
    consent_for_treatment: false,
    consent_for_data_processing: false,
  });
  const [honeypot, setHoneypot] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const [idempotencyKey] = useState<string>(() =>
    typeof crypto !== 'undefined' ? crypto.randomUUID() : '',
  );

  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => addDays(new Date(), i)), []);

  useEffect(() => {
    trackEvent(clinicSlug, 'wizard_started');
    void fetch(`/api/public/clinics/${clinicSlug}/doctors`).then(r => r.json()).then((res) => {
      const list: WizardDoctor[] = (res.data ?? []).map((d: { id: string; name: string; photo_url: string | null; specialty: { id: string; name: string } | null; languages: string[] }) => ({
        id: d.id,
        name: d.name,
        photo_url: d.photo_url,
        specialty: d.specialty,
        languages: d.languages ?? [],
      }));
      setDoctors(list);
      const specSet = new Map<string, { id: string; name: string }>();
      for (const d of list) {
        if (d.specialty) specSet.set(d.specialty.id, d.specialty);
      }
      setSpecialties([...specSet.values()]);
    }).catch(() => undefined);

    void fetch('/api/public/auth/me', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { data?: { patient?: { name?: string | null; phone?: string | null; email?: string | null } | null } } | null) => {
        const patient = json?.data?.patient;
        if (!patient) return;
        const fullName = (patient.name ?? '').trim();
        const [first, ...rest] = fullName.split(/\s+/);
        setForm((prev) => ({
          ...prev,
          first_name: prev.first_name || first || '',
          last_name: prev.last_name || rest.join(' ') || '',
          phone: prev.phone || patient.phone || '',
          email: prev.email || patient.email || '',
        }));
      })
      .catch(() => undefined);
  }, [clinicSlug]);

  useEffect(() => {
    if (!doctorId) return;
    setDoctorServices([]);
    setServiceId(null);
    void fetch(`/api/public/clinics/${clinicSlug}/doctors/${doctorId}`).then(r => r.json()).then((res) => {
      const list: WizardService[] = (res.data?.services ?? []).map((s: { id: string; name: string; duration_minutes: number; price: number | null }) => ({
        id: s.id,
        name: s.name,
        duration_minutes: s.duration_minutes,
        price: s.price,
      }));
      setDoctorServices(list);
      if (initialServiceId && list.some(s => s.id === initialServiceId)) {
        setServiceId(initialServiceId);
      }
    }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doctorId, clinicSlug]);

  const filteredDoctors = useMemo(
    () => (specialtyId ? doctors.filter(d => d.specialty?.id === specialtyId) : doctors),
    [doctors, specialtyId],
  );

  const fetchSlots = useCallback(async (day: string) => {
    if (!doctorId || !serviceId) return;
    setLoadingSlots(true);
    setSlotError('');
    setSelectedSlot(null);
    try {
      const res = await fetch(`/api/public/slots?clinic_slug=${clinicSlug}&doctor_id=${doctorId}&service_id=${serviceId}&date=${day}`);
      const json = await res.json();
      if (!res.ok) {
        setSlotError(json.message ?? t('errors.slotsFailed'));
      } else {
        setSlots(json.data?.slots ?? []);
      }
    } catch {
      setSlotError(t('errors.slotsFailed'));
    } finally {
      setLoadingSlots(false);
    }
  }, [clinicSlug, doctorId, serviceId, t]);

  useEffect(() => {
    if (date) void fetchSlots(date);
  }, [date, fetchSlots]);

  const selectedService = doctorServices.find(s => s.id === serviceId);
  const selectedDoctor = doctors.find(d => d.id === doctorId);

  const step = STEPS[stepIndex];

  const canAdvance = (() => {
    switch (step) {
      case 'specialty': return true;
      case 'doctor': return Boolean(doctorId);
      case 'service': return Boolean(serviceId);
      case 'date': return Boolean(date);
      case 'patient': return Object.keys(formErrors).length === 0;
      default: return true;
    }
  })();

  const goNext = () => {
    if (step === 'specialty') {
      trackEvent(clinicSlug, 'step_specialty');
    } else if (step === 'doctor') {
      trackEvent(clinicSlug, 'step_doctor', { doctor_id: doctorId ?? '' });
    } else if (step === 'service') {
      trackEvent(clinicSlug, 'step_service', { service_id: serviceId ?? '' });
    } else if (step === 'date') {
      trackEvent(clinicSlug, 'step_date', { date: date ?? '' });
    } else if (step === 'patient') {
      trackEvent(clinicSlug, 'step_patient_info');
    }
    setStepIndex(i => Math.min(i + 1, STEPS.length - 1));
  };

  const validatePatient = () => {
    const parsed = publicPatientInfoSchema.safeParse({
      ...form,
      email: form.email || undefined,
      notes: form.notes || undefined,
      consent_for_treatment: Boolean(form.consent_for_treatment),
      consent_for_data_processing: Boolean(form.consent_for_data_processing),
    });
    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as string;
        if (!errors[key]) errors[key] = issue.message;
      }
      setFormErrors(errors);
      return false;
    }
    setFormErrors({});
    return true;
  };

  const handleSubmit = async () => {
    if (honeypot !== '') return;
    if (!validatePatient() || !doctorId || !serviceId || !selectedSlot || !date || !idempotencyKey) return;

    setSubmitting(true);
    setSubmitError('');
    trackEvent(clinicSlug, 'booking_submitted');

    try {
      const res = await fetch('/api/public/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clinic_slug: clinicSlug,
          doctor_id: doctorId,
          service_id: serviceId,
          date,
          start_time: selectedSlot,
          patient: {
            first_name: form.first_name,
            last_name: form.last_name,
            phone: form.phone,
            email: form.email || '',
            notes: form.notes || '',
            consent_for_treatment: form.consent_for_treatment,
            consent_for_data_processing: form.consent_for_data_processing,
          },
          idempotency_key: idempotencyKey,
          source: 'online_booking',
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        setSubmitError(json.message ?? t('errors.submitFailed'));
        trackEvent(clinicSlug, 'booking_failed', { reason: json.code ?? 'unknown' });
        setSubmitting(false);
        return;
      }

      const token = json.data?.appointment?.confirmation_token;
      router.push(`/booking/confirmed?token=${encodeURIComponent(token ?? '')}`);
    } catch {
      setSubmitError(t('errors.submitFailed'));
      setSubmitting(false);
    }
  };

  const formatPrice = (price: number | null) =>
    price !== null && price !== undefined
      ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(price)
      : '';

  const inputClass = (hasError: boolean) =>
    `min-h-[44px] w-full rounded-xl border ${hasError ? 'border-red-400 dark:border-red-700' : 'border-slate-200 dark:border-slate-700'} bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E7A8B] focus:outline-none focus:ring-2 focus:ring-[#0E7A8B]/20 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500`;

  return (
    <div className="mx-auto max-w-2xl px-3 pb-20 sm:px-4 sm:pb-16">
      {/* Progress */}
      <ol className="mt-6 flex items-center gap-1" aria-label={t('progress')}>
        {STEPS.map((s, i) => (
          <li key={s} className="flex flex-1 items-center gap-1" aria-current={i === stepIndex ? 'step' : undefined}>
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums ${
                i < stepIndex
                  ? 'bg-[#0E7A8B] text-white'
                  : i === stepIndex
                    ? 'border-2 border-[#0E7A8B] text-[#0E7A8B] dark:border-[#3FA7B6] dark:text-[#3FA7B6]'
                    : 'border border-slate-300 text-slate-400 dark:border-slate-700 dark:text-slate-500'
              }`}
              aria-hidden="true"
            >
              {i < stepIndex ? <Check className="h-3.5 w-3.5" /> : i + 1}
            </span>
            {i < STEPS.length - 1 && <span className={`h-0.5 flex-1 ${i < stepIndex ? 'bg-[#0E7A8B]' : 'bg-slate-200 dark:bg-slate-800'}`} aria-hidden="true" />}
          </li>
        ))}
      </ol>

      {(initialUrgency || initialSuggestedDuration) && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#0E7A8B]/25 bg-[#0E7A8B]/5 px-4 py-3 text-xs dark:border-[#3FA7B6]/30 dark:bg-[#0E7A8B]/15">
          <div className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-100">
            <Sparkles className="h-4 w-4 text-[#0E7A8B] dark:text-[#3FA7B6]" aria-hidden="true" />
            <span>
              {t('triageBanner', {
                urgency: (initialUrgency ?? 'routine').toUpperCase(),
                minutes: initialSuggestedDuration ?? 30,
              })}
            </span>
          </div>
          {initialSuggestedDuration && (
            <span className="rounded-lg bg-white px-2.5 py-0.5 font-semibold tabular-nums text-[#0E7A8B] dark:bg-slate-900 dark:text-[#3FA7B6]">
              {t('durationMinutes', { minutes: initialSuggestedDuration })}
            </span>
          )}
        </div>
      )}

      <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:mt-6 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        {/* STEP: Specialty */}
        {step === 'specialty' && (
          <section aria-label={t('stepSpecialty')}>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('stepSpecialty')}</h2>
            {specialties.length === 0 ? (
              <p className="mt-3 text-sm text-slate-400 dark:text-slate-500">{t('noSpecialties')}</p>
            ) : (
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {specialties.map(s => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => { setSpecialtyId(s.id); setDoctorId(null); setServiceId(null); goNext(); }}
                    className="min-h-[48px] touch-manipulation rounded-xl border border-slate-200 px-4 py-3 text-start text-sm font-medium text-slate-900 transition-all hover:border-[#0E7A8B]/50 hover:bg-slate-50 active:scale-[0.99] dark:border-slate-800 dark:text-slate-100 dark:hover:border-[#3FA7B6]/50 dark:hover:bg-slate-800"
                  >
                    {s.name}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={goNext}
                  className="min-h-[48px] touch-manipulation rounded-xl border border-dashed border-slate-300 px-4 py-3 text-start text-sm font-medium text-slate-500 transition-all hover:border-[#0E7A8B]/40 hover:bg-slate-50 active:scale-[0.99] dark:border-slate-700 dark:text-slate-400 dark:hover:border-[#3FA7B6]/40 dark:hover:bg-slate-800"
                >
                  {t('allDoctors')}
                </button>
              </div>
            )}
          </section>
        )}

        {/* STEP: Doctor */}
        {step === 'doctor' && (
          <section aria-label={t('stepDoctor')}>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('stepDoctor')}</h2>
            <div className="mt-4 space-y-2">
              {filteredDoctors.length === 0 && <p className="text-sm text-slate-400 dark:text-slate-500">{t('noDoctors')}</p>}
              {filteredDoctors.map(d => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => { setDoctorId(d.id); setServiceId(null); goNext(); }}
                  className="flex min-h-[60px] w-full touch-manipulation items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-start transition-all hover:border-[#0E7A8B]/50 hover:bg-slate-50 active:scale-[0.99] dark:border-slate-800 dark:hover:border-[#3FA7B6]/50 dark:hover:bg-slate-800"
                >
                  {d.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={d.photo_url} alt="" className="h-11 w-11 rounded-full object-cover" />
                  ) : (
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0E7A8B] text-sm font-bold text-white" aria-hidden="true">
                      {d.name.charAt(0)}
                    </span>
                  )}
                  <span>
                    <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{d.name}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">{d.specialty?.name ?? t('generalPractitioner')}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* STEP: Service */}
        {step === 'service' && (
          <section aria-label={t('stepService')}>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('stepService')}</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{selectedDoctor?.name}</p>
            <div className="mt-4 space-y-2.5">
              {doctorServices.length === 0 && <p className="text-sm text-slate-400 dark:text-slate-500">{t('noServices')}</p>}
              {doctorServices.map(s => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => { setServiceId(s.id); goNext(); }}
                  className="flex min-h-[56px] w-full touch-manipulation items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3 text-start transition-all hover:border-[#0E7A8B]/50 hover:bg-slate-50 active:scale-[0.99] dark:border-slate-800 dark:hover:border-[#3FA7B6]/50 dark:hover:bg-slate-800"
                >
                  <span>
                    <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{s.name}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">{t('durationMinutes', { minutes: s.duration_minutes })}</span>
                  </span>
                  {formatPrice(s.price) && <span className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">{formatPrice(s.price)}</span>}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* STEP: Date */}
        {step === 'date' && (
          <section aria-label={t('stepDate')}>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('stepDate')}</h2>
            <div
              className="mt-4 -mx-1 flex gap-2.5 overflow-x-auto px-1 pb-2.5 snap-x snap-mandatory touch-pan-x"
              role="radiogroup"
              aria-label={t('stepDate')}
            >
              {days.map(day => {
                const iso = format(day, 'yyyy-MM-dd');
                const selected = date === iso;
                return (
                  <button
                    key={iso}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => { setDate(iso); setSlots([]); setSelectedSlot(null); }}
                    className={`flex min-h-[74px] min-w-[68px] shrink-0 snap-start touch-manipulation flex-col items-center justify-center gap-0.5 rounded-xl border px-3.5 py-2.5 transition-all active:scale-95 ${
                      selected
                        ? 'border-[#0E7A8B] bg-[#0E7A8B]/12 text-[#0E7A8B] ring-1 ring-[#0E7A8B]/30 dark:border-[#3FA7B6] dark:bg-[#0E7A8B]/20 dark:text-[#3FA7B6]'
                        : 'border-slate-200 text-slate-600 hover:border-[#0E7A8B]/40 dark:border-slate-700 dark:text-slate-400 dark:hover:border-[#3FA7B6]/40'
                    }`}
                  >
                    <span className="text-[11px] font-medium opacity-75">{format(day, 'EEE')}</span>
                    <span className="text-base font-bold tabular-nums leading-tight">{format(day, 'd')}</span>
                    <span className="text-[11px] font-medium opacity-75">{format(day, 'MMM')}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* STEP: Slots (part of date) */}
        {step === 'date' && date && (
          <section className="mt-6" aria-label={t('stepSlots')}>
            {loadingSlots && (
              <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> {t('loadingSlots')}
              </div>
            )}
            {!loadingSlots && slotError && <p className="text-sm text-red-600 dark:text-red-400">{slotError}</p>}
            {!loadingSlots && !slotError && slots.length === 0 && (
              <p className="text-sm text-slate-500 dark:text-slate-400">{t('noSlots')}</p>
            )}
            {!loadingSlots && slots.length > 0 && (
              <div className="grid grid-cols-2 min-[380px]:grid-cols-3 sm:grid-cols-4 gap-2.5" role="radiogroup" aria-label={t('stepSlots')}>
                {slots.map(slot => {
                  const time = slot.start_time.slice(11, 16);
                  const selected = selectedSlot === slot.start_time;
                  return (
                    <button
                      key={slot.start_time}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setSelectedSlot(slot.start_time)}
                      className={`min-h-[46px] touch-manipulation rounded-xl border px-3 py-2.5 text-sm font-semibold tabular-nums transition-all active:scale-95 ${
                        selected
                          ? 'border-[#0E7A8B] bg-[#0E7A8B] text-white shadow-xs'
                          : 'border-slate-200 text-slate-800 hover:border-[#0E7A8B]/50 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      {time}
                    </button>
                  );
                })}
              </div>
            )}
            {!loadingSlots && !slotError && slots.length > 0 && !selectedSlot && (
              <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" /> {t('selectSlotHint')}
              </p>
            )}
          </section>
        )}

        {/* STEP: Patient */}
        {step === 'patient' && (
          <section aria-label={t('stepPatient')}>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('stepPatient')}</h2>
            <form className="mt-4 space-y-4" onSubmit={e => { e.preventDefault(); if (validatePatient()) goNext(); }}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="first_name" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t('firstName')} *
                  </label>
                  <input
                    id="first_name"
                    className={inputClass(Boolean(formErrors.first_name))}
                    value={form.first_name}
                    onChange={e => setForm(f => ({ ...f, first_name: e.target.value }))}
                    autoComplete="given-name"
                    required
                  />
                  {formErrors.first_name && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{formErrors.first_name}</p>}
                </div>
                <div>
                  <label htmlFor="last_name" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t('lastName')} *
                  </label>
                  <input
                    id="last_name"
                    className={inputClass(Boolean(formErrors.last_name))}
                    value={form.last_name}
                    onChange={e => setForm(f => ({ ...f, last_name: e.target.value }))}
                    autoComplete="family-name"
                    required
                  />
                  {formErrors.last_name && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{formErrors.last_name}</p>}
                </div>
              </div>
              <div>
                <label htmlFor="phone" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t('phone')} *
                </label>
                <input
                  id="phone"
                  type="tel"
                  dir="ltr"
                  className={inputClass(Boolean(formErrors.phone))}
                  value={form.phone}
                  onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                  autoComplete="tel"
                  placeholder="+961 3 123 456"
                  required
                />
                {formErrors.phone && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{formErrors.phone}</p>}
              </div>
              <div>
                <label htmlFor="email" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t('email')}
                </label>
                <input
                  id="email"
                  type="email"
                  dir="ltr"
                  className={inputClass(Boolean(formErrors.email))}
                  value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                  autoComplete="email"
                />
                {formErrors.email && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{formErrors.email}</p>}
              </div>
              <div>
                <label htmlFor="notes" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t('notes')}
                </label>
                <textarea
                  id="notes"
                  rows={3}
                  className={inputClass(false)}
                  value={form.notes}
                  onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                  placeholder={t('notesPlaceholder')}
                />
              </div>

              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
                <label className="flex min-h-[44px] cursor-pointer touch-manipulation items-center gap-3 py-1 text-sm text-slate-900 dark:text-slate-100">
                  <input
                    type="checkbox"
                    checked={form.consent_for_treatment}
                    onChange={e => setForm(f => ({ ...f, consent_for_treatment: e.target.checked }))}
                    className="h-5 w-5 shrink-0 rounded border-slate-300 text-[#0E7A8B] focus:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800"
                  />
                  <span>{t('consentTreatment')}</span>
                </label>
                {formErrors.consent_for_treatment && <p className="text-xs text-red-600 dark:text-red-400">{formErrors.consent_for_treatment}</p>}

                <label className="flex min-h-[44px] cursor-pointer touch-manipulation items-center gap-3 py-1 text-sm text-slate-900 dark:text-slate-100">
                  <input
                    type="checkbox"
                    checked={form.consent_for_data_processing}
                    onChange={e => setForm(f => ({ ...f, consent_for_data_processing: e.target.checked }))}
                    className="h-5 w-5 shrink-0 rounded border-slate-300 text-[#0E7A8B] focus:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800"
                  />
                  <span>{t('consentDataProcessing')}</span>
                </label>
                {formErrors.consent_for_data_processing && <p className="text-xs text-red-600 dark:text-red-400">{formErrors.consent_for_data_processing}</p>}
              </div>
              {/* Honeypot — hidden from real users */}
              <div className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden" aria-hidden="true">
                <label htmlFor="website">Website</label>
                <input id="website" type="text" value={honeypot} onChange={e => setHoneypot(e.target.value)} tabIndex={-1} autoComplete="off" />
              </div>
            </form>
          </section>
        )}

        {/* STEP: Review */}
        {step === 'review' && (
          <section aria-label={t('stepReview')}>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('stepReview')}</h2>
            <dl className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {[
                [t('doctor'), selectedDoctor?.name],
                [t('service'), selectedService?.name],
                [t('date'), date ? format(new Date(`${date}T00:00:00`), 'EEEE, dd MMMM yyyy') : ''],
                [t('time'), selectedSlot ? selectedSlot.slice(11, 16) : ''],
                [t('duration'), selectedService ? t('durationMinutes', { minutes: selectedService.duration_minutes }) : ''],
                [t('name'), `${form.first_name} ${form.last_name}`.trim()],
                [t('phone'), form.phone],
                form.email ? [t('email'), form.email] : null,
              ].filter((row): row is string[] => row !== null).map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-3 px-4 py-3">
                  <dt className="text-sm text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className="text-sm font-medium text-slate-900 dark:text-slate-100">{value}</dd>
                </div>
              ))}
            </dl>

            {submitError && (
              <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                {submitError}
              </p>
            )}

            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="mt-5 flex min-h-[48px] w-full touch-manipulation items-center justify-center gap-2 rounded-xl bg-[#0E7A8B] px-5 py-3.5 text-sm font-semibold text-white transition-all hover:bg-[#0B5E6B] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
              {submitting ? t('submitting') : t('confirmBooking')}
            </button>
          </section>
        )}

        {/* Step navigation */}
        {step !== 'review' && step !== 'patient' && (
          <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={() => setStepIndex(i => Math.max(0, i - 1))}
              disabled={stepIndex === 0}
              className={`flex min-h-[46px] touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 sm:border-transparent dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 ${
                stepIndex === 0 ? 'hidden sm:invisible sm:flex' : ''
              }`}
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" /> {t('back')}
            </button>
            <button
              type="button"
              onClick={goNext}
              disabled={!canAdvance}
              className="flex min-h-[46px] w-full touch-manipulation items-center justify-center gap-1.5 rounded-xl bg-[#0E7A8B] px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-[#0B5E6B] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
            >
              {t('continue')} <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            </button>
          </div>
        )}

        {step === 'patient' && (
          <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={() => setStepIndex(i => Math.max(0, i - 1))}
              className="flex min-h-[46px] w-full touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 sm:w-auto sm:border-transparent dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" /> {t('back')}
            </button>
            <button
              type="button"
              onClick={() => { if (validatePatient()) goNext(); }}
              className="flex min-h-[46px] w-full touch-manipulation items-center justify-center gap-1.5 rounded-xl bg-[#0E7A8B] px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-[#0B5E6B] active:scale-[0.99] sm:w-auto"
            >
              {t('reviewBooking')} <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <p className="mt-4 flex items-center justify-center gap-1 text-xs text-slate-400 dark:text-slate-500">
        <Star className="h-3.5 w-3.5" aria-hidden="true" /> {t('secureBooking')}
      </p>
    </div>
  );
}
