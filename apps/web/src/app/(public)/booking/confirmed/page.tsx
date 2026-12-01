'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { CalendarPlus, CheckCircle2, Loader2, Download } from 'lucide-react';
import { format } from 'date-fns';
import { Link } from '@/lib/i18n/config';
import { generateIcs } from '@/lib/public/ics';
import { buildBookingVerificationUrl, buildQrPngFilename, dataUrlToPngBlob } from '@/lib/public/qr';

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
  const [downloadingQr, setDownloadingQr] = useState(false);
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
    void import('qrcode').then(async ({ toCanvas, toDataURL }) => {
      if (cancelled || !canvasRef.current) return;
      const verifyUrl = buildBookingVerificationUrl(window.location.origin, token);
      try {
        await toCanvas(canvasRef.current, verifyUrl, { width: 180, margin: 1, errorCorrectionLevel: 'M' });
        const highResPng = await toDataURL(verifyUrl, {
          width: 512,
          margin: 2,
          errorCorrectionLevel: 'M',
          type: 'image/png',
        }).catch(() => canvasRef.current?.toDataURL('image/png') ?? '');
        if (!cancelled && highResPng) {
          setQrDataUrl(highResPng);
        }
      } catch {
        // Ignore transient canvas errors
      }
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

  const handleQrPngDownload = async () => {
    if (!data || !token || downloadingQr) return;
    setDownloadingQr(true);
    try {
      let pngDataUrl = qrDataUrl;
      if (!pngDataUrl) {
        const { toDataURL } = await import('qrcode');
        const verifyUrl = buildBookingVerificationUrl(window.location.origin, token);
        pngDataUrl = await toDataURL(verifyUrl, {
          width: 512,
          margin: 2,
          errorCorrectionLevel: 'M',
          type: 'image/png',
        }).catch(() => canvasRef.current?.toDataURL('image/png') ?? '');
        if (pngDataUrl) {
          setQrDataUrl(pngDataUrl);
        }
      }
      if (!pngDataUrl) return;

      const blob = dataUrlToPngBlob(pngDataUrl);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = buildQrPngFilename(data.appointment_number);
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingQr(false);
    }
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
        <Loader2 className="h-6 w-6 animate-spin text-[#0E7A8B] dark:text-[#3FA7B6]" aria-label={t('loading')} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">{t('errors.title')}</p>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{error}</p>
          <Link href="/search" className="mt-6 inline-block rounded-xl bg-[#0E7A8B] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0B5E6B]">
            {t('backToSearch')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 pb-16">
      <div className="mt-8 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" aria-hidden="true" />
        <h1 className="mt-3 text-2xl font-bold text-slate-900 dark:text-slate-100">{t('confirmed')}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('confirmationSent')}</p>
      </div>

      <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('appointmentNumber')}</p>
            <p className="font-mono text-lg font-bold text-slate-900 dark:text-slate-100" dir="ltr">{data.appointment_number}</p>
          </div>
          <span className="rounded-xl bg-[#0E7A8B]/10 px-3 py-1 text-xs font-semibold text-[#0E7A8B] dark:bg-[#0E7A8B]/20 dark:text-[#3FA7B6]">
            {t('status.' + data.status, { defaultValue: data.status })}
          </span>
        </div>

        <dl className="divide-y divide-slate-100 px-5 dark:divide-slate-800">
          {[
            [t('doctor'), data.doctor?.name],
            [t('service'), data.service?.name],
            [t('clinic'), data.clinic?.name],
            [t('date'), start ? format(start, 'EEEE, dd MMMM yyyy') : ''],
            [t('time'), start ? `${format(start, 'HH:mm')} – ${end ? format(end, 'HH:mm') : ''} (${data.timezone})` : ''],
            [t('patient'), data.patient_name],
          ].map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-3 py-3">
              <dt className="text-sm text-slate-500 dark:text-slate-400">{label}</dt>
              <dd className="text-sm font-medium text-slate-900 dark:text-slate-100">{value}</dd>
            </div>
          ))}
        </dl>

        {/* QR verification */}
        <div className="flex items-center gap-4 border-t border-slate-100 px-5 py-4 dark:border-slate-800">
          <canvas ref={canvasRef} className="h-[100px] w-[100px] rounded-lg border border-slate-200 dark:border-slate-700" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('qrTitle')}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t('qrHint')}</p>
          </div>
        </div>

        <div className="flex gap-3 border-t border-slate-100 px-5 py-4 dark:border-slate-800">
          <button
            type="button"
            onClick={handleIcsDownload}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            {t('addToCalendar')}
          </button>
          <button
            type="button"
            onClick={() => void handleQrPngDownload()}
            disabled={downloadingQr}
            aria-label={t('downloadQr')}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#0E7A8B]/30 bg-[#0E7A8B]/5 px-4 py-2.5 text-sm font-medium text-[#0E7A8B] transition-colors hover:bg-[#0E7A8B]/10 disabled:opacity-50 dark:border-[#3FA7B6]/30 dark:bg-[#0E7A8B]/15 dark:text-[#3FA7B6] dark:hover:bg-[#0E7A8B]/25"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {t('downloadQr')}
          </button>
        </div>
      </div>

      <div className="mt-6 space-y-2 text-center">
        {data.clinic?.phone && (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t('needHelp')} <a href={`tel:${data.clinic.phone}`} dir="ltr" className="font-medium text-[#0E7A8B] hover:text-[#0B5E6B] dark:text-[#3FA7B6]">{data.clinic.phone}</a>
          </p>
        )}
        <Link href={data.clinic ? `/clinic/${data.clinic.slug}` : '/search'} className="text-sm font-semibold text-[#0E7A8B] hover:text-[#0B5E6B] dark:text-[#3FA7B6]">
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
