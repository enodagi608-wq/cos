'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Toast } from '@/components/ui/Toast';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';

const SELECT_CLASS =
  'h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white';

type ReportType = 'appointments' | 'revenue' | 'patients';

interface DoctorOption {
  id: string;
  name: string;
}

interface PreviewRow {
  [key: string]: string;
}

const REPORT_ENDPOINTS: Record<ReportType, string> = {
  appointments: '/api/reports/appointments',
  revenue: '/api/reports/revenue',
  patients: '/api/reports/patients',
};

const DEFAULT_PREVIEW_ROWS: Record<ReportType, number> = {
  appointments: 50,
  revenue: 50,
  patients: 50,
};

export default function ReportsPage() {
  const t = useTranslations('reports');
  const [type, setType] = useState<ReportType>('appointments');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [status, setStatus] = useState('');
  const [doctors, setDoctors] = useState<DoctorOption[]>([]);
  const [preview, setPreview] = useState<PreviewRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<null | 'csv' | 'pdf'>(null);
  const [toast, setToast] = useState<{ title: string; variant: 'success' | 'error' } | null>(null);

  useEffect(() => {
    void fetch('/api/doctors?limit=100')
      .then((r) => (r.ok ? (r.json() as Promise<{ data: DoctorOption[] }>) : null))
      .then((json) => setDoctors(json?.data ?? []))
      .catch(() => setDoctors([]));
  }, []);

  const loadPreview = useCallback(async () => {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (type === 'appointments') {
      if (doctorId) params.set('doctor_id', doctorId);
      if (status) params.set('status', status);
    }
    params.set('format', 'csv');
    params.set('limit', String(DEFAULT_PREVIEW_ROWS[type]));

    setLoading(true);
    try {
      const res = await fetch(`${REPORT_ENDPOINTS[type]}?${params.toString()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error();
      const text = await res.text();
      const lines = text.trim().split(/\r?\n/);
      if (lines.length <= 1) {
        setPreview([]);
        return;
      }
      const headers = (lines[0] ?? '').split(',');
      const rows = lines.slice(1).map((line) => {
        const cells = parseCsvLine(line);
        const row: PreviewRow = {};
        headers.forEach((h, i) => {
          row[h] = cells[i] ?? '';
        });
        return row;
      });
      setPreview(rows);
    } catch {
      setToast({ title: t('errors.loadFailed'), variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [type, from, to, doctorId, status, t]);

  useEffect(() => {
    void loadPreview();
  }, [loadPreview]);

  const parseCsvLine = (line: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"') {
          if (line[i + 1] === '"') {
            current += '"';
            i += 1;
          } else {
            inQuotes = false;
          }
        } else {
          current += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        result.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current);
    return result;
  };

  const exportReport = async (format: 'csv' | 'pdf') => {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (type === 'appointments') {
      if (doctorId) params.set('doctor_id', doctorId);
      if (status) params.set('status', status);
    }
    params.set('format', format);

    setExporting(format);
    try {
      const res = await fetch(`${REPORT_ENDPOINTS[type]}?${params.toString()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition') ?? '';
      const match = /filename="([^"]+)"/.exec(disposition);
      const filename = match?.[1] ?? `${type}_report.${format}`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setToast({ title: t('exported'), variant: 'success' });
    } catch {
      setToast({ title: t('errors.exportFailed'), variant: 'error' });
    } finally {
      setExporting(null);
    }
  };

  const headers = preview.length > 0 ? Object.keys(preview[0] ?? {}) : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('title')}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t('subtitle')}</p>
      </div>

      <Card>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-1.5">
            <span className="text-sm font-medium text-slate-900 dark:text-white">{t('type')}</span>
            <select value={type} onChange={(e) => setType(e.target.value as ReportType)} className={`w-full ${SELECT_CLASS}`}>
              <option value="appointments">{t('types.appointments')}</option>
              <option value="revenue">{t('types.revenue')}</option>
              <option value="patients">{t('types.patients')}</option>
            </select>
          </div>
          <Input label={t('from')} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <Input label={t('to')} type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          {type === 'appointments' && (
            <>
              <div className="space-y-1.5">
                <span className="text-sm font-medium text-slate-900 dark:text-white">{t('doctor')}</span>
                <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} className={`w-full ${SELECT_CLASS}`}>
                  <option value="">{t('allDoctors')}</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <span className="text-sm font-medium text-slate-900 dark:text-white">{t('status')}</span>
                <select value={status} onChange={(e) => setStatus(e.target.value)} className={`w-full ${SELECT_CLASS}`}>
                  <option value="">{t('allStatuses')}</option>
                  {['pending', 'confirmed', 'checked_in', 'waiting', 'in_progress', 'completed', 'cancelled', 'no_show', 'rescheduled'].map((s) => (
                    <option key={s} value={s}>
                      {t(`statuses.${s}`)}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
          <div className="flex items-end gap-3">
            <Button variant="primary" onClick={() => void loadPreview()}>
              {t('refresh')}
            </Button>
            <Button
              variant="secondary"
              onClick={() => void exportReport('csv')}
              disabled={exporting !== null}
              loading={exporting === 'csv'}
            >
              <FileSpreadsheet className="h-4 w-4" />
              {t('downloadCsv')}
            </Button>
            {type !== 'patients' && (
              <Button
                variant="outline"
                onClick={() => void exportReport('pdf')}
                disabled={exporting !== null}
                loading={exporting === 'pdf'}
              >
                <FileText className="h-4 w-4" />
                {t('downloadPdf')}
              </Button>
            )}
          </div>
        </div>
      </Card>

      <Card title={t('preview', { count: DEFAULT_PREVIEW_ROWS[type] })}>
        {loading ? (
          <TableSkeleton />
        ) : preview.length === 0 ? (
          <EmptyState
            icon={<Download className="h-8 w-8 text-slate-400 dark:text-slate-500" />}
            title={t('noData')}
            description={t('noDataDesc')}
          />
        ) : (
          <div className="overflow-x-auto" dir="ltr">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  {headers.map((h) => (
                    <th key={h} className="px-3 py-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {preview.slice(0, 12).map((row, i) => (
                  <tr key={i} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    {headers.map((h) => (
                      <td key={h} className="px-3 py-2 text-slate-700 dark:text-slate-300">
                        {row[h] ?? ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {preview.length > 12 && (
              <p className="mt-3 text-center text-xs text-slate-500 dark:text-slate-400">
                {t('showing', { shown: 12, total: preview.length })}
              </p>
            )}
          </div>
        )}
      </Card>

      {toast && (
        <Toast
          open
          onOpenChange={(open) => {
            if (!open) setToast(null);
          }}
          title={toast.title}
          variant={toast.variant}
        />
      )}
    </div>
  );
}
