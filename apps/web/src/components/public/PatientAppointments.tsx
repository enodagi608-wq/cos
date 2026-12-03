'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { CalendarX2, CalendarClock, Loader2, Map as MapIcon, MapPin, RefreshCw } from 'lucide-react';
import { addDays, format } from 'date-fns';
import { Link } from '@/lib/i18n/config';
import { NearbyClinicsMapPanel } from '@/components/reception/NearbyClinicsMapPanel';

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
  const [scope, setScope] = useState<'upcoming' | 'past' | 'nearby_map'>('upcoming');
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

  const load = useCallback(async (targetScope: 'upcoming' | 'past' = scope === 'past' ? 'past' : 'upcoming') => {
    setLoading(true);
    try {
      const res = await fetch(`/api/public/patient/appointments?scope=${targetScope}`);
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
    if (scope === 'nearby_map') return;
    void load(scope);
  }, [load, scope]);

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
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">{t('signInRequired')}</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t('signInRequiredHint')}</p>
          <Link href="/login?redirect=/patient/appointments" className="mt-6 inline-block rounded-xl bg-[#0E7A8B] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0B5E6B]">
            {t('signIn')}
          </Link>
        </div>
      </div>
    );
  }

  const statusLabel = (status: string) => t(`status.${status}`, { defaultValue: status });

  return (
    <div className={`mx-auto px-3 pb-20 sm:px-4 sm:pb-16 ${scope === 'nearby_map' ? 'max-w-5xl' : 'max-w-3xl'}`}>
      <div className="mt-5 flex flex-col gap-3 sm:mt-6 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t('myAppointments')}</h1>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center sm:gap-2.5">
          {scope !== 'nearby_map' && (
            <button
              type="button"
              onClick={() => void load(scope)}
              className="flex min-h-[44px] touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label={t('refresh')}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" /> {t('refresh')}
            </button>
          )}
          <Link href="/patient/dashboard" className="flex min-h-[44px] touch-manipulation items-center justify-center rounded-xl border border-[#0E7A8B]/30 bg-[#0E7A8B]/5 px-3.5 py-2.5 text-center text-sm font-medium text-[#0E7A8B] hover:bg-[#0E7A8B]/10 dark:border-[#3FA7B6]/30 dark:text-[#3FA7B6]">
            {t('dashboard.title')}
          </Link>
          <Link href="/patient/settings" className={`flex min-h-[44px] touch-manipulation items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-center text-sm font-medium text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 ${scope !== 'nearby_map' ? 'col-span-2 sm:col-span-1' : ''}`}>
            {t('settings')}
          </Link>
        </div>
      </div>

      <div className="mt-4 flex gap-1.5 overflow-x-auto rounded-xl bg-slate-100 p-1.5 text-sm font-medium snap-x snap-mandatory touch-pan-x sm:overflow-visible dark:bg-slate-800" role="tablist" aria-label={t('scope')}>
        {(['upcoming', 'past', 'nearby_map'] as const).map(s => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={scope === s}
            onClick={() => { setScope(s); }}
            className={`flex min-h-[44px] shrink-0 snap-start touch-manipulation items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2.5 transition-colors sm:flex-1 ${scope === s ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'}`}
          >
            {s === 'nearby_map' && <MapIcon className="h-4 w-4 shrink-0 text-[#0E7A8B] dark:text-[#3FA7B6]" aria-hidden="true" />}
            <span>{t(`tab.${s}`)}</span>
          </button>
        ))}
      </div>

      {scope === 'nearby_map' ? (
        <div className="mt-6">
          <NearbyClinicsMapPanel mode="patient" />
        </div>
      ) : (
        <>
          {loading && (
            <div className="mt-8 flex justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-[#0E7A8B] dark:text-[#3FA7B6]" aria-label={t('loading')} />
            </div>
          )}

          {!loading && appointments.length === 0 && (
            <div className="mt-10 rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 p-10 text-center dark:border-slate-800 dark:bg-slate-900/40">
              <CalendarClock className="mx-auto h-10 w-10 text-slate-400 dark:text-slate-500" aria-hidden="true" />
              <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                {scope === 'upcoming' ? t('noUpcoming') : t('noPast')}
              </p>
              <Link href="/search" className="mt-4 inline-block rounded-xl bg-[#0E7A8B] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0B5E6B]">
                {t('bookNew')}
              </Link>
            </div>
          )}

          <ul className="mt-6 space-y-4">
        {appointments.map(appt => {
          const start = new Date(appt.start_time);
          return (
            <li key={appt.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {appt.services?.name} <span className="font-normal text-slate-500 dark:text-slate-400">— {appt.doctors?.name}</span>
                  </p>
                  <p className="mt-0.5 text-sm tabular-nums text-slate-600 dark:text-slate-400">
                    {format(start, 'EEEE, dd MMMM yyyy')} · {format(start, 'HH:mm')}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-slate-400 dark:text-slate-500" dir="ltr">{appt.appointment_number}</p>
                  {appt.clinics && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                      <MapPin className="h-3 w-3" aria-hidden="true" />
                      {appt.clinics.name}{appt.clinics.city ? ` — ${appt.clinics.city}` : ''}
                    </p>
                  )}
                </div>
                <span className="rounded-xl border border-[#0E7A8B]/25 bg-[#0E7A8B]/10 px-3 py-1 text-xs font-semibold text-[#0E7A8B] dark:border-[#3FA7B6]/30 dark:bg-[#0E7A8B]/20 dark:text-[#3FA7B6]">
                  {statusLabel(appt.status)}
                </span>
              </div>

              {scope === 'upcoming' && (appt.status === 'pending' || appt.status === 'confirmed') && (
                <div className="mt-4 flex flex-col gap-2.5 border-t border-slate-100 pt-4 min-[380px]:flex-row dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setRescheduling(appt)}
                    className="flex min-h-[44px] flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <CalendarClock className="h-4 w-4" aria-hidden="true" /> {t('reschedule')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCancelling(appt)}
                    className="flex min-h-[44px] flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-red-200 px-4 py-2.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <CalendarX2 className="h-4 w-4" aria-hidden="true" /> {t('cancel')}
                  </button>
                </div>
              )}
            </li>
          );
        })}
          </ul>
        </>
      )}

      {/* Reschedule modal */}
      {rescheduling && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={t('rescheduleTitle')}>
          <div className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-2xl sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">{t('rescheduleTitle')}</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{rescheduling.services?.name} — {rescheduling.doctors?.name}</p>

            <div className="mt-4 -mx-1 flex gap-2.5 overflow-x-auto px-1 pb-2.5 snap-x snap-mandatory touch-pan-x" role="radiogroup" aria-label={t('pickDate')}>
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
                    className={`flex min-h-[72px] min-w-[66px] shrink-0 snap-start touch-manipulation flex-col items-center justify-center gap-0.5 rounded-xl border px-3.5 py-2.5 transition-all active:scale-95 ${
                      selected ? 'border-[#0E7A8B] bg-[#0E7A8B]/12 text-[#0E7A8B] ring-1 ring-[#0E7A8B]/30 dark:border-[#3FA7B6] dark:bg-[#0E7A8B]/20 dark:text-[#3FA7B6]' : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-400'
                    }`}
                  >
                    <span className="text-[11px] font-medium opacity-75">{format(day, 'EEE')}</span>
                    <span className="text-base font-bold tabular-nums leading-tight">{format(day, 'd')}</span>
                    <span className="text-[11px] font-medium opacity-75">{format(day, 'MMM')}</span>
                  </button>
                );
              })}
            </div>

            {reschedDate && (
              <div className="mt-4">
                {reschedBusy ? (
                  <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> {t('loadingSlots')}
                  </div>
                ) : reschedError ? (
                  <p className="text-sm text-red-600 dark:text-red-400">{reschedError}</p>
                ) : reschedSlots.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">{t('noSlots')}</p>
                ) : (
                  <div className="grid grid-cols-2 min-[380px]:grid-cols-3 gap-2.5 sm:grid-cols-4" role="radiogroup" aria-label={t('pickTime')}>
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
                          className={`min-h-[44px] touch-manipulation rounded-xl border px-3 py-2.5 text-sm font-semibold tabular-nums transition-all active:scale-95 ${
                            selected ? 'border-[#0E7A8B] bg-[#0E7A8B] text-white' : 'border-slate-200 text-slate-900 hover:border-[#0E7A8B]/50 dark:border-slate-700 dark:text-slate-100 dark:hover:border-[#3FA7B6]/50'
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

            <div className="mt-5 flex flex-col-reverse gap-2.5 min-[380px]:flex-row min-[380px]:gap-3">
              <button
                type="button"
                onClick={() => setRescheduling(null)}
                className="min-h-[46px] flex-1 touch-manipulation rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                {t('close')}
              </button>
              <button
                type="button"
                onClick={() => void handleReschedule()}
                disabled={!reschedSlot || reschedBusy}
                className="flex min-h-[46px] flex-1 touch-manipulation items-center justify-center gap-2 rounded-xl bg-[#0E7A8B] px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#0B5E6B] disabled:opacity-50"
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
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={t('cancelTitle')}>
          <div className="w-full max-w-md rounded-t-2xl border border-slate-200 bg-white p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-2xl sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">{t('cancelTitle')}</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {cancelling.services?.name} — {format(new Date(cancelling.start_time), 'EEEE, dd MMMM yyyy, HH:mm')}
            </p>
            <label htmlFor="cancel_reason" className="mt-4 block text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('cancelReason')} *
            </label>
            <textarea
              id="cancel_reason"
              rows={3}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E7A8B] focus:outline-none focus:ring-2 focus:ring-[#0E7A8B]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              value={cancelReason}
              onChange={e => setCancelReason(e.target.value)}
            />
            {cancelError && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{cancelError}</p>}
            <div className="mt-4 flex flex-col-reverse gap-2.5 min-[380px]:flex-row min-[380px]:gap-3">
              <button
                type="button"
                onClick={() => setCancelling(null)}
                className="min-h-[46px] flex-1 touch-manipulation rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                {t('close')}
              </button>
              <button
                type="button"
                onClick={() => void handleCancel()}
                disabled={cancelReason.trim().length < 2 || cancelBusy}
                className="flex min-h-[46px] flex-1 touch-manipulation items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-red-700 disabled:opacity-50"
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
