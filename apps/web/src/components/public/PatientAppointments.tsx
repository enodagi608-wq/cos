'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { CalendarX2, CalendarClock, Loader2, MapPin, RefreshCw } from 'lucide-react';
import { addDays, format } from 'date-fns';
import { Link } from '@/lib/i18n/config';

interface PortalAppointment {
  id: string;
  appointment_number: string;
  status: string;
  start_time: string;
  end_time: string;
  timezone: string;
  doctors: { id: string; name: string } | null;
  services: { id: string; name: string; duration_minutes: number; price: number | null } | null;
  clinics: { id: string; slug: string; name: string; address: string | null; city: string | null; phone: string | null } | null;
}

interface Slot {
  start_time: string;
  end_time: string;
}

export function PatientAppointments() {
  const t = useTranslations('public.patient');

  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [scope, setScope] = useState<'upcoming' | 'past'>('upcoming');
  const [appointments, setAppointments] = useState<PortalAppointment[]>([]);
  const [loading, setLoading] = useState(true);

  // Reschedule state
  const [rescheduling, setRescheduling] = useState<PortalAppointment | null>(null);
  const [reschedDate, setReschedDate] = useState<string>('');
  const [reschedSlots, setReschedSlots] = useState<Slot[]>([]);
  const [reschedSlot, setReschedSlot] = useState<string>('');
  const [reschedBusy, setReschedBusy] = useState(false);
  const [reschedError, setReschedError] = useState('');

  // Cancel state
  const [cancelling, setCancelling] = useState<PortalAppointment | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState('');

  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => addDays(new Date(), i)), []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/public/patient/appointments?scope=${scope}`);
      if (res.status === 401) {
        setSignedIn(false);
        return;
      }
      const json = await res.json();
      setAppointments(json.data ?? []);
      setSignedIn(true);
    } catch {
      setSignedIn(false);
    } finally {
      setLoading(false);
    }
  }, [scope]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!rescheduling) return;
    setReschedDate('');
    setReschedSlots([]);
    setReschedSlot('');
    setReschedError('');
  }, [rescheduling]);

  const fetchRescheduleSlots = async (date: string) => {
    if (!rescheduling?.clinics?.slug || !rescheduling.doctors?.id || !rescheduling.services?.id) return;
    setReschedBusy(true);
    setReschedError('');
    setReschedSlot('');
    try {
      const res = await fetch(
        `/api/public/slots?clinic_slug=${rescheduling.clinics.slug}&doctor_id=${rescheduling.doctors.id}&service_id=${rescheduling.services.id}&date=${date}`,
      );
      const json = await res.json();
      if (!res.ok) {
        setReschedError(json.message ?? t('errors.slotsFailed'));
      } else {
        setReschedSlots(json.data?.slots ?? []);
      }
    } catch {
      setReschedError(t('errors.slotsFailed'));
    } finally {
      setReschedBusy(false);
    }
  };

  const handleReschedule = async () => {
    if (!rescheduling || !reschedSlot) return;
    setReschedBusy(true);
    setReschedError('');
    try {
      const res = await fetch(`/api/public/patient/appointments/${rescheduling.id}/reschedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: reschedDate, start_time: reschedSlot }),
      });
      const json = await res.json();
      if (!res.ok) {
        setReschedError(json.message ?? t('errors.rescheduleFailed'));
        return;
      }
      setRescheduling(null);
      void load();
    } finally {
      setReschedBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!cancelling || cancelReason.trim().length < 2) return;
    setCancelBusy(true);
    setCancelError('');
    try {
      const res = await fetch(`/api/public/patient/appointments/${cancelling.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: cancelReason.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setCancelError(json.message ?? t('errors.cancelFailed'));
        return;
      }
      setCancelling(null);
      setCancelReason('');
      void load();
    } finally {
      setCancelBusy(false);
    }
  };

  if (signedIn === false) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="text-xl font-bold text-[#0F172A]">{t('signInRequired')}</h1>
        <p className="mt-2 text-sm text-[#64748B]">{t('signInRequiredHint')}</p>
        <Link href="/patient/login" className="mt-6 inline-block rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8]">
          {t('signIn')}
        </Link>
      </div>
    );
  }

  const statusLabel = (status: string) => t(`status.${status}`, { defaultValue: status });

  return (
    <div className="mx-auto max-w-3xl px-4 pb-16">
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[#0F172A]">{t('myAppointments')}</h1>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void load()}
            className="flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm text-[#64748B] hover:bg-[#F8FAFC]"
            aria-label={t('refresh')}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> {t('refresh')}
          </button>
          <Link href="/patient/settings" className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm text-[#64748B] hover:bg-[#F8FAFC]">
            {t('settings')}
          </Link>
        </div>
      </div>

      <div className="mt-4 flex rounded-xl bg-[#F1F5F9] p-1 text-sm font-medium" role="tablist" aria-label={t('scope')}>
        {(['upcoming', 'past'] as const).map(s => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={scope === s}
            onClick={() => { setScope(s); }}
            className={`flex-1 rounded-lg px-3 py-2 transition-colors ${scope === s ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#64748B]'}`}
          >
            {t(`tab.${s}`)}
          </button>
        ))}
      </div>

      {loading && (
        <div className="mt-8 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" aria-label={t('loading')} />
        </div>
      )}

      {!loading && appointments.length === 0 && (
        <div className="mt-10 text-center">
          <CalendarClock className="mx-auto h-10 w-10 text-[#94A3B8]" aria-hidden="true" />
          <p className="mt-3 text-sm text-[#64748B]">
            {scope === 'upcoming' ? t('noUpcoming') : t('noPast')}
          </p>
          <Link href="/search" className="mt-4 inline-block rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8]">
            {t('bookNew')}
          </Link>
        </div>
      )}

      <ul className="mt-6 space-y-4">
        {appointments.map(appt => {
          const start = new Date(appt.start_time);
          return (
            <li key={appt.id} className="rounded-2xl border border-[#E2E8F0] p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-[#0F172A]">
                    {appt.services?.name} <span className="font-normal text-[#64748B]">— {appt.doctors?.name}</span>
                  </p>
                  <p className="mt-0.5 text-sm text-[#64748B]">
                    {format(start, 'EEEE, dd MMMM yyyy')} · {format(start, 'HH:mm')}
                  </p>
                  <p className="mt-0.5 text-xs text-[#94A3B8]" dir="ltr">{appt.appointment_number}</p>
                  {appt.clinics && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-[#94A3B8]">
                      <MapPin className="h-3 w-3" aria-hidden="true" />
                      {appt.clinics.name}{appt.clinics.city ? ` — ${appt.clinics.city}` : ''}
                    </p>
                  )}
                </div>
                <span className="rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1D4ED8]">
                  {statusLabel(appt.status)}
                </span>
              </div>

              {scope === 'upcoming' && (appt.status === 'pending' || appt.status === 'confirmed') && (
                <div className="mt-4 flex gap-2 border-t border-[#F1F5F9] pt-4">
                  <button
                    type="button"
                    onClick={() => setRescheduling(appt)}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC]"
                  >
                    <CalendarClock className="h-4 w-4" aria-hidden="true" /> {t('reschedule')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCancelling(appt)}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 px-3 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50"
                  >
                    <CalendarX2 className="h-4 w-4" aria-hidden="true" /> {t('cancel')}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {/* Reschedule modal */}
      {rescheduling && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={t('rescheduleTitle')}>
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl">
            <h2 className="text-lg font-bold text-[#0F172A]">{t('rescheduleTitle')}</h2>
            <p className="mt-1 text-sm text-[#64748B]">{rescheduling.services?.name} — {rescheduling.doctors?.name}</p>

            <div className="mt-4 flex gap-2 overflow-x-auto pb-2" role="radiogroup" aria-label={t('pickDate')}>
              {days.map(day => {
                const iso = format(day, 'yyyy-MM-dd');
                const selected = reschedDate === iso;
                return (
                  <button
                    key={iso}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => { setReschedDate(iso); void fetchRescheduleSlots(iso); }}
                    className={`flex shrink-0 flex-col items-center rounded-xl border px-3 py-2 transition-colors ${
                      selected ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]' : 'border-[#E2E8F0] text-[#475569]'
                    }`}
                  >
                    <span className="text-[11px] opacity-70">{format(day, 'EEE')}</span>
                    <span className="text-sm font-bold">{format(day, 'd')}</span>
                    <span className="text-[10px] opacity-70">{format(day, 'MMM')}</span>
                  </button>
                );
              })}
            </div>

            {reschedDate && (
              <div className="mt-4">
                {reschedBusy ? (
                  <div className="flex items-center gap-2 text-sm text-[#64748B]">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> {t('loadingSlots')}
                  </div>
                ) : reschedError ? (
                  <p className="text-sm text-red-600">{reschedError}</p>
                ) : reschedSlots.length === 0 ? (
                  <p className="text-sm text-[#64748B]">{t('noSlots')}</p>
                ) : (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="radiogroup" aria-label={t('pickTime')}>
                    {reschedSlots.map(slot => {
                      const time = slot.start_time.slice(11, 16);
                      const selected = reschedSlot === slot.start_time;
                      return (
                        <button
                          key={slot.start_time}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => setReschedSlot(slot.start_time)}
                          className={`rounded-xl border px-3 py-2 text-sm font-semibold transition-colors ${
                            selected ? 'border-[#2563EB] bg-[#2563EB] text-white' : 'border-[#E2E8F0] text-[#0F172A] hover:border-[#2563EB]/50'
                          }`}
                        >
                          {time}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setRescheduling(null)}
                className="flex-1 rounded-xl border border-[#E2E8F0] px-4 py-2.5 text-sm font-medium text-[#64748B] hover:bg-[#F8FAFC]"
              >
                {t('close')}
              </button>
              <button
                type="button"
                onClick={() => void handleReschedule()}
                disabled={!reschedSlot || reschedBusy}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
              >
                {reschedBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {t('confirmReschedule')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel modal */}
      {cancelling && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={t('cancelTitle')}>
          <div className="w-full max-w-md rounded-t-2xl bg-white p-5 sm:rounded-2xl">
            <h2 className="text-lg font-bold text-[#0F172A]">{t('cancelTitle')}</h2>
            <p className="mt-1 text-sm text-[#64748B]">
              {cancelling.services?.name} — {format(new Date(cancelling.start_time), 'EEEE, dd MMMM yyyy, HH:mm')}
            </p>
            <label htmlFor="cancel_reason" className="mt-4 block text-xs font-medium text-[#475569]">
              {t('cancelReason')} *
            </label>
            <textarea
              id="cancel_reason"
              rows={3}
              className="mt-1 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
              value={cancelReason}
              onChange={e => setCancelReason(e.target.value)}
            />
            {cancelError && <p className="mt-2 text-sm text-red-600">{cancelError}</p>}
            <div className="mt-4 flex gap-3">
              <button
                type="button"
                onClick={() => setCancelling(null)}
                className="flex-1 rounded-xl border border-[#E2E8F0] px-4 py-2.5 text-sm font-medium text-[#64748B] hover:bg-[#F8FAFC]"
              >
                {t('close')}
              </button>
              <button
                type="button"
                onClick={() => void handleCancel()}
                disabled={cancelReason.trim().length < 2 || cancelBusy}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {cancelBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {t('confirmCancel')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
