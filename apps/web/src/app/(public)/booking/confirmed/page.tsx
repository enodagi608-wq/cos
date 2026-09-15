'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { CalendarPlus, CheckCircle2, Loader2, Download } from 'lucide-react';
import { format } from 'date-fns';
import { Link } from '@/lib/i18n/config';
import { generateIcs } from '@/lib/public/ics';

interface ConfirmationData {
  id: string;
  appointment_number: string;
  status: string;
  start_time: string;
  end_time: string;
  timezone: string;
  source: string;
  doctor: { id: string; name: string } | null;
  service: { id: string; name: string; name_ar: string | null; duration_minutes: number; price: number | null } | null;
  clinic: { id: string; slug: string; name: string; address: string | null; city: string | null; phone: string | null; logo_url: string | null; timezone: string } | null;
  patient_name: string | null;
  patient_phone: string | null;
}

function ConfirmationInner() {
  const t = useTranslations('public.confirmation');
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const [data, setData] = useState<ConfirmationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!token) {
      setError(t('errors.missingToken'));
      setLoading(false);
      return;
    }
    void fetch(`/api/public/booking/confirm?token=${encodeURIComponent(token)}`)
      .then(async res => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.message ?? 'not_found');
        setData(json.data);
      })
      .catch(() => setError(t('errors.notFound')))
      .finally(() => setLoading(false));
  }, [token, t]);

  // QR code rendering (client-side, lazy)
  useEffect(() => {
    if (!data || !token) return;
    let cancelled = false;
    void import('qrcode').then(({ toCanvas }) => {
      if (cancelled || !canvasRef.current) return;
      const verifyUrl = `${window.location.origin}/booking/confirmed?token=${encodeURIComponent(token)}`;
      toCanvas(canvasRef.current, verifyUrl, { width: 180, margin: 1, errorCorrectionLevel: 'M' })
        .then(() => {
          setQrDataUrl(canvasRef.current?.toDataURL() ?? '');
        })
        .catch(() => undefined);
    });
    return () => { cancelled = true; };
  }, [data, token]);

  const start = data ? new Date(data.start_time) : null;
  const end = data ? new Date(data.end_time) : null;

  const handleIcsDownload = () => {
    if (!data || !start || !end) return;
    const ics = generateIcs({
      appointmentNumber: data.appointment_number,
      title: `${data.service?.name ?? 'Appointment'} — ${data.doctor?.name ?? ''}`,
      description: `Appointment ${data.appointment_number} with ${data.doctor?.name ?? ''}`,
      location: data.clinic ? [data.clinic.name, data.clinic.address, data.clinic.city].filter(Boolean).join(', ') : undefined,
      start: data.start_time,
      end: data.end_time,
    });
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `appointment-${data.appointment_number}.ics`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const recordEvent = () => {
    if (!data) return;
    void fetch('/api/public/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clinic_slug: data.clinic?.slug,
        event_type: 'booking_confirmed',
        event_data: { appointment_number: data.appointment_number },
      }),
    }).catch(() => undefined);
  };
  useEffect(() => {
    if (data) recordEvent();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" aria-label={t('loading')} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-lg font-semibold text-[#0F172A]">{t('errors.title')}</p>
        <p className="mt-2 text-sm text-[#64748B]">{error}</p>
        <Link href="/search" className="mt-6 inline-block rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white">
          {t('backToSearch')}
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 pb-16">
      <div className="mt-8 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-[#22C55E]" aria-hidden="true" />
        <h1 className="mt-3 text-2xl font-bold text-[#0F172A]">{t('confirmed')}</h1>
        <p className="mt-1 text-sm text-[#64748B]">{t('confirmationSent')}</p>
      </div>

      <div className="mt-6 rounded-2xl border border-[#E2E8F0]">
        <div className="flex items-center justify-between border-b border-[#F1F5F9] px-5 py-4">
          <div>
            <p className="text-xs text-[#64748B]">{t('appointmentNumber')}</p>
            <p className="text-lg font-bold text-[#0F172A]" dir="ltr">{data.appointment_number}</p>
          </div>
          <span className="rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1D4ED8]">
            {t('status.' + data.status, { defaultValue: data.status })}
          </span>
        </div>

        <dl className="divide-y divide-[#F1F5F9] px-5">
          {[
            [t('doctor'), data.doctor?.name],
            [t('service'), data.service?.name],
            [t('clinic'), data.clinic?.name],
            [t('date'), start ? format(start, 'EEEE, dd MMMM yyyy') : ''],
            [t('time'), start ? `${format(start, 'HH:mm')} – ${end ? format(end, 'HH:mm') : ''} (${data.timezone})` : ''],
            [t('patient'), data.patient_name],
          ].map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-3 py-3">
              <dt className="text-sm text-[#64748B]">{label}</dt>
              <dd className="text-sm font-medium text-[#0F172A]">{value}</dd>
            </div>
          ))}
        </dl>

        {/* QR verification */}
        <div className="flex items-center gap-4 border-t border-[#F1F5F9] px-5 py-4">
          <canvas ref={canvasRef} className="h-[100px] w-[100px] rounded-lg border border-[#E2E8F0]" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-[#0F172A]">{t('qrTitle')}</p>
            <p className="mt-1 text-xs leading-relaxed text-[#64748B]">{t('qrHint')}</p>
          </div>
        </div>

        <div className="flex gap-3 border-t border-[#F1F5F9] px-5 py-4">
          <button
            type="button"
            onClick={handleIcsDownload}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] px-4 py-2.5 text-sm font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC]"
          >
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            {t('addToCalendar')}
          </button>
          <button
            type="button"
            onClick={() => {
              if (!qrDataUrl) return;
              const anchor = document.createElement('a');
              anchor.href = qrDataUrl;
              anchor.download = `appointment-${data.appointment_number}-qr.png`;
              document.body.appendChild(anchor);
              anchor.click();
              document.body.removeChild(anchor);
            }}
            disabled={!qrDataUrl}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] px-4 py-2.5 text-sm font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] disabled:opacity-50"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {t('downloadQr')}
          </button>
        </div>
      </div>

      <div className="mt-6 space-y-2 text-center">
        {data.clinic?.phone && (
          <p className="text-sm text-[#64748B]">
            {t('needHelp')} <a href={`tel:${data.clinic.phone}`} dir="ltr" className="font-medium text-[#2563EB]">{data.clinic.phone}</a>
          </p>
        )}
        <Link href={data.clinic ? `/clinic/${data.clinic.slug}` : '/search'} className="text-sm font-medium text-[#2563EB] hover:text-[#1D4ED8]">
          {t('backToClinic')}
        </Link>
      </div>
    </div>
  );
}

export default function ConfirmationPage() {
  return (
    <Suspense fallback={null}>
      <ConfirmationInner />
    </Suspense>
  );
}
