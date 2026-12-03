'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import jsQR from 'jsqr';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { PatientAvatar } from '@/components/ui/PatientAvatar';
import { QR_SCAN_DEBOUNCE_MS, shouldAcceptQrScan } from '@/lib/appointments/qr-debounce';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  ImageUp,
  QrCode,
  AlertCircle,
  Loader2,
  Stethoscope,
  Clock,
  RotateCcw,
} from 'lucide-react';

export interface CheckedInAppointment {
  id: string;
  appointment_number: string;
  start_time: string;
  end_time: string;
  status: string;
  notes?: string | null;
  doctors?: { id: string; name: string; color?: string | null } | null;
  patients?: { id: string; name: string; phone?: string | null; gender?: string | null } | null;
  services?: { id: string; name: string; name_ar?: string | null; duration_minutes: number } | null;
}

interface QrScannerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCheckedIn: (appointment: CheckedInAppointment, alreadyCheckedIn: boolean) => void;
  onStatusUpdate?: (appointmentId: string, newStatus: 'waiting' | 'in_progress') => Promise<boolean | void>;
}

interface NativeBarcodeDetector {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue?: string }>>;
}

type BarcodeDetectorConstructor = new (options?: { formats?: string[] }) => NativeBarcodeDetector;

interface RecentScanEntry {
  id: string;
  appointmentNumber: string;
  patientName: string;
  status: string;
  alreadyCheckedIn: boolean;
}

export function QrScannerModal({ open, onOpenChange, onCheckedIn, onStatusUpdate }: QrScannerModalProps) {
  const t = useTranslations();
  const locale = useLocale();
  const isAr = locale === 'ar';

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastDecodedRef = useRef<{ value: string; at: number }>({ value: '', at: 0 });
  const lastProcessedScanAtRef = useRef<number>(0);
  const lastFrameScanRef = useRef<number>(0);
  const submittingRef = useRef(false);
  const wasCameraActiveRef = useRef(false);
  const detectorRef = useRef<NativeBarcodeDetector | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string>('');
  const [manualCode, setManualCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [pendingCode, setPendingCode] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState('');
  const [updatingNextStatus, setUpdatingNextStatus] = useState<'waiting' | 'in_progress' | null>(null);
  const [recentScans, setRecentScans] = useState<RecentScanEntry[]>([]);
  const [scanResult, setScanResult] = useState<{
    appointment: CheckedInAppointment;
    alreadyCheckedIn: boolean;
  } | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const submitQrPayload = useCallback(
    async (rawPayload: string) => {
      const trimmed = rawPayload.trim();
      const nowMs = Date.now();
      if (!trimmed || submittingRef.current) return;
      if (nowMs - lastProcessedScanAtRef.current < QR_SCAN_DEBOUNCE_MS) return;

      lastProcessedScanAtRef.current = nowMs;
      submittingRef.current = true;
      setSubmitting(true);
      setPendingCode(trimmed);
      setErrorMessage('');

      try {
        const res = await fetch('/api/appointments/qr-checkin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ qr_payload: trimmed }),
        });
        const json = (await res.json().catch(() => ({}))) as {
          appointment?: CheckedInAppointment;
          already_checked_in?: boolean;
          message?: string;
        };
        if (!res.ok || !json.appointment) {
          // Allow immediate retry with a different valid code while still debouncing repeated identical invalid scans in scanFrame
          lastProcessedScanAtRef.current = 0;
          setErrorMessage(json.message ?? t('reception.qrInvalid'));
          return;
        }

        // Start 2-second cooldown from completion of a valid scan to prevent accidental double check-ins
        lastProcessedScanAtRef.current = Date.now();
        const already = Boolean(json.already_checked_in);
        setScanResult({ appointment: json.appointment, alreadyCheckedIn: already });
        setRecentScans((prev) => {
          const entry: RecentScanEntry = {
            id: json.appointment!.id,
            appointmentNumber: json.appointment!.appointment_number,
            patientName: json.appointment!.patients?.name || json.appointment!.appointment_number,
            status: json.appointment!.status,
            alreadyCheckedIn: already,
          };
          return [entry, ...prev.filter((item) => item.id !== entry.id)].slice(0, 3);
        });
        setManualCode('');
        stopCamera();
        onCheckedIn(json.appointment, already);
      } catch {
        lastProcessedScanAtRef.current = 0;
        setErrorMessage(t('common.error'));
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
        setPendingCode('');
      }
    },
    [onCheckedIn, stopCamera, t],
  );

  const startCamera = useCallback(async () => {
    setCameraError('');
    setErrorMessage('');
    lastDecodedRef.current = { value: '', at: 0 };

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(t('reception.qrCameraUnavailable'));
      return;
    }

    if (!detectorRef.current && typeof window !== 'undefined' && 'BarcodeDetector' in window) {
      try {
        const Ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector;
        if (Ctor) {
          detectorRef.current = new Ctor({ formats: ['qr_code'] });
        }
      } catch {
        detectorRef.current = null;
      }
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      wasCameraActiveRef.current = true;
      setCameraActive(true);

      const videoEl = videoRef.current;
      if (videoEl) {
        videoEl.srcObject = stream;
        await videoEl.play().catch(() => {});
      }

      const scanFrame = async () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || !streamRef.current) return;

        const now = performance.now();
        if (
          !submittingRef.current &&
          now - lastFrameScanRef.current >= 80 &&
          video.readyState === video.HAVE_ENOUGH_DATA &&
          video.videoWidth > 0 &&
          video.videoHeight > 0
        ) {
          lastFrameScanRef.current = now;
          let decoded: string | null = null;

          if (detectorRef.current) {
            try {
              const detected = await detectorRef.current.detect(video);
              decoded = detected[0]?.rawValue?.trim() || null;
            } catch {
              detectorRef.current = null;
            }
          }

          if (!decoded) {
            if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth;
            if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const code = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: 'dontInvert',
              });
              decoded = code?.data?.trim() || null;
            }
          }

          if (decoded) {
            const nowMs = Date.now();
            const canAccept = shouldAcceptQrScan({
              nowMs,
              decoded,
              lastDecodedValue: lastDecodedRef.current.value,
              lastDecodedAtMs: lastDecodedRef.current.at,
              lastValidScanAtMs: lastProcessedScanAtRef.current,
              inFlight: submittingRef.current,
              debounceMs: QR_SCAN_DEBOUNCE_MS,
            });
            if (canAccept) {
              lastDecodedRef.current = { value: decoded, at: nowMs };
              void submitQrPayload(decoded);
              return;
            }
          }
        }

        if (streamRef.current) {
          rafRef.current = window.requestAnimationFrame(() => {
            void scanFrame();
          });
        }
      };

      rafRef.current = window.requestAnimationFrame(() => {
        void scanFrame();
      });
    } catch {
      wasCameraActiveRef.current = false;
      setCameraError(t('reception.qrCameraDenied'));
      stopCamera();
    }
  }, [stopCamera, submitQrPayload, t]);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setScanResult(null);
      setErrorMessage('');
      setCameraError('');
      setPendingCode('');
      wasCameraActiveRef.current = false;
      lastDecodedRef.current = { value: '', at: 0 };
    }
    return () => {
      stopCamera();
    };
  }, [open, stopCamera]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMessage('');
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setErrorMessage(t('reception.qrImageDecodeFailed'));
        return;
      }
      const img = new window.Image();
      img.onload = () => {
        const canvas = canvasRef.current ?? document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          setErrorMessage(t('reception.qrImageDecodeFailed'));
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (!code?.data) {
          setErrorMessage(t('reception.qrImageDecodeFailed'));
          return;
        }
        void submitQrPayload(code.data);
      };
      img.onerror = () => {
        setErrorMessage(t('reception.qrImageDecodeFailed'));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    void submitQrPayload(manualCode);
  };

  const handleAdvanceStatus = async (nextStatus: 'waiting' | 'in_progress') => {
    if (!scanResult || !onStatusUpdate) return;
    setErrorMessage('');
    setUpdatingNextStatus(nextStatus);
    try {
      const ok = await onStatusUpdate(scanResult.appointment.id, nextStatus);
      if (ok === false) {
        setErrorMessage(t('common.error'));
        return;
      }
      setScanResult((prev) =>
        prev
          ? {
              ...prev,
              appointment: { ...prev.appointment, status: nextStatus },
            }
          : null,
      );
      setRecentScans((prev) =>
        prev.map((item) =>
          item.id === scanResult.appointment.id ? { ...item, status: nextStatus } : item,
        ),
      );
    } catch {
      setErrorMessage(t('common.error'));
    } finally {
      setUpdatingNextStatus(null);
    }
  };

  const handleScanAnother = () => {
    setScanResult(null);
    setErrorMessage('');
    lastDecodedRef.current = { value: '', at: 0 };
    if (wasCameraActiveRef.current) {
      void startCamera();
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t('reception.scanQrTitle')}
      description={t('reception.scanQrDesc')}
      className="max-w-lg"
    >
      <div className="space-y-4">
        <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

        {/* Instant Live Feedback Loop Banner */}
        <div aria-live="polite" className="space-y-2">
          {submitting && (
            <div
              role="status"
              className="flex items-center gap-2.5 rounded-xl border border-[#0E7A8B]/30 bg-[#0E7A8B]/8 px-3.5 py-2.5 text-xs font-medium text-[#0E7A8B] dark:border-[#3FA7B6]/40 dark:bg-[#0E7A8B]/15 dark:text-[#3FA7B6]"
            >
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
              <span className="truncate">
                {t('reception.qrCheckingIn')}
                {pendingCode ? ` (${pendingCode.slice(0, 24)})` : ''}
              </span>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
            >
              <div className="flex items-start gap-2 min-w-0">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
              {!scanResult && !cameraActive && wasCameraActiveRef.current && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void startCamera()}
                  className="shrink-0"
                >
                  <RotateCcw className="me-1 h-3.5 w-3.5" />
                  {t('reception.qrResumeCamera')}
                </Button>
              )}
            </div>
          )}
        </div>

        {scanResult ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/25">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                    {scanResult.alreadyCheckedIn
                      ? t('reception.qrAlreadyCheckedIn')
                      : t('reception.qrCheckedInSuccess')}
                  </p>
                  <Badge variant="success" size="sm">
                    {t(`appointment.status.${scanResult.appointment.status}`)}
                  </Badge>
                </div>

                {scanResult.appointment.patients && (
                  <div className="flex items-center gap-2.5 rounded-xl bg-white/90 p-2.5 dark:bg-slate-900/80">
                    <PatientAvatar
                      name={scanResult.appointment.patients.name}
                      seed={scanResult.appointment.patients.id}
                      size="sm"
                      shape="circle"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {scanResult.appointment.patients.name}
                      </p>
                      <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {scanResult.appointment.appointment_number}
                        {scanResult.appointment.patients.phone ? ` · ${scanResult.appointment.patients.phone}` : ''}
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {scanResult.appointment.doctors?.name && (
                    <span className="flex items-center gap-1">
                      <Stethoscope className="h-3.5 w-3.5" />
                      {scanResult.appointment.doctors.name}
                    </span>
                  )}
                  {scanResult.appointment.services && (
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {isAr && scanResult.appointment.services.name_ar
                        ? scanResult.appointment.services.name_ar
                        : scanResult.appointment.services.name}
                    </span>
                  )}
                  <span className="tabular-nums">
                    {new Date(scanResult.appointment.start_time).toLocaleTimeString(locale, {
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: false,
                    })}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {onStatusUpdate && scanResult.appointment.status === 'checked_in' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    loading={updatingNextStatus === 'waiting'}
                    onClick={() => void handleAdvanceStatus('waiting')}
                  >
                    {t('reception.markWaiting')}
                  </Button>
                )}
                {onStatusUpdate &&
                  (scanResult.appointment.status === 'checked_in' ||
                    scanResult.appointment.status === 'waiting') && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      loading={updatingNextStatus === 'in_progress'}
                      onClick={() => void handleAdvanceStatus('in_progress')}
                    >
                      {t('reception.startAppointment')}
                    </Button>
                  )}
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="secondary" size="sm" onClick={handleScanAnother}>
                  <QrCode className="me-1.5 h-3.5 w-3.5" />
                  {t('reception.scanAnother')}
                </Button>
                <Button type="button" size="sm" onClick={() => onOpenChange(false)}>
                  {t('common.confirm')}
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Camera Viewport (keep <video> mounted so stream attaches cleanly on first start) */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950/95 dark:border-slate-800">
              <div className={cameraActive ? 'relative aspect-[4/3] w-full' : 'hidden'}>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="h-44 w-44 rounded-2xl border-2 border-[#3FA7B6]/90 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)]" />
                </div>
              </div>
              {!cameraActive && (
                <div className="flex aspect-[16/9] flex-col items-center justify-center gap-3 px-4 py-6 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0E7A8B]/20 text-[#3FA7B6]">
                    <QrCode className="h-6 w-6" />
                  </div>
                  <p className="max-w-xs text-xs text-slate-300">
                    {cameraError || t('reception.qrCameraHint')}
                  </p>
                </div>
              )}
            </div>

            {/* Camera / Upload Controls */}
            <div className="flex flex-wrap items-center gap-2">
              {cameraActive ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    wasCameraActiveRef.current = false;
                    stopCamera();
                  }}
                >
                  <CameraOff className="me-1.5 h-4 w-4" />
                  {t('reception.stopCamera')}
                </Button>
              ) : (
                <Button type="button" size="sm" onClick={() => void startCamera()}>
                  <Camera className="me-1.5 h-4 w-4" />
                  {t('reception.startCamera')}
                </Button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleImageUpload}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <ImageUp className="me-1.5 h-4 w-4" />
                {t('reception.uploadQrImage')}
              </Button>
            </div>

            {/* Manual Code Fallback */}
            <form onSubmit={handleManualSubmit} className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <label
                htmlFor="qr-manual-input"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                {t('reception.qrManualLabel')}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="qr-manual-input"
                  type="text"
                  value={manualCode}
                  onChange={(e) => {
                    setManualCode(e.target.value);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder={t('reception.qrManualPlaceholder')}
                  className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E7A8B] focus:outline-none focus:ring-2 focus:ring-[#0E7A8B]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500"
                />
                <Button type="submit" disabled={!manualCode.trim() || submitting} className="shrink-0">
                  {submitting && <Loader2 className="me-1.5 h-4 w-4 animate-spin" />}
                  {t('reception.checkIn')}
                </Button>
              </div>
            </form>
          </>
        )}

        {/* Session Recent Scans */}
        {recentScans.length > 0 && (
          <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {t('reception.qrRecentScans')}
            </p>
            <ul className="space-y-1.5">
              {recentScans.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                    {entry.patientName}{' '}
                    <span className="font-mono text-[11px] text-slate-400">· {entry.appointmentNumber}</span>
                  </span>
                  <Badge variant="success" size="sm">
                    {t(`appointment.status.${entry.status}`)}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Modal>
  );
}
