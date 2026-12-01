'use client';

import { useEffect, useState, useCallback, Suspense } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useAuth } from '@/providers/AuthProvider';
import { useSearchParams } from 'next/navigation';
import { useRealtimeTable, emitLocalRealtimeEvent, useLocalRealtimeEvent } from '@/lib/realtime/useRealtimeChannel';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Toast } from '@/components/ui/Toast';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ChevronLeft, ChevronRight, Send, RotateCcw, Check, CheckCheck, AlertTriangle } from 'lucide-react';

interface Notification {
  id: string;
  channel: string;
  title: string;
  body: string;
  status: string;
  is_read?: boolean;
  provider: string | null;
  error_message: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  created_at: string;
  templates: { code: string; channel: string } | null;
  appointments: { patients: { name: string } | null } | null;
}

interface PatientOption {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
}

interface TemplateOption {
  id: string;
  code: string;
  channel: string;
  subject: string | null;
  body: string;
}

interface FailedJob {
  id: string;
  type: string;
  status: string;
  last_error: string | null;
  created_at: string;
}

const STATUS_VARIANTS: Record<string, 'default' | 'success' | 'warning' | 'danger' | 'primary' | 'purple'> = {
  pending: 'default',
  sent: 'primary',
  delivered: 'success',
  read: 'purple',
  failed: 'danger',
};

function NotificationsContent() {
  const t = useTranslations();
  const locale = useLocale();
  const { profile } = useAuth();
  const searchParams = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [channelFilter, setChannelFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') ?? '');
  const [failedJobs, setFailedJobs] = useState<FailedJob[]>([]);

  const [sendModalOpen, setSendModalOpen] = useState(false);
  const [patients, setPatients] = useState<PatientOption[]>([]);
  const [templates, setTemplates] = useState<TemplateOption[]>([]);
  const [patientId, setPatientId] = useState('');
  const [channel, setChannel] = useState<'whatsapp' | 'sms' | 'email'>('whatsapp');
  const [templateId, setTemplateId] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [customBody, setCustomBody] = useState('');
  const [sending, setSending] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({
    open: false,
    title: '',
  });

  const load = useCallback(
    async (silent = false) => {
      if (!profile?.clinic_id) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      try {
        const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
        if (channelFilter) params.set('channel', channelFilter);
        if (statusFilter) params.set('status', statusFilter);

        const [notifRes, jobRes] = await Promise.all([
          fetch(`/api/communication/notifications?${params}`, { cache: 'no-store' }),
          fetch('/api/communication/jobs?status=failed&page_size=10', { cache: 'no-store' }),
        ]);
        const data = (await notifRes.json()) as { data?: Notification[]; total?: number; unread_count?: number };
        setNotifications(data.data ?? []);
        setTotal(data.total ?? 0);
        setUnreadCount(data.unread_count ?? 0);

        if (jobRes.ok) {
          const jobsData = (await jobRes.json()) as { data?: FailedJob[] };
          setFailedJobs(jobsData.data ?? []);
        }
      } catch {
        if (!silent) {
          setToast({ open: true, title: t('common.error'), variant: 'error' });
        }
      } finally {
        setLoading(false);
      }
    },
    [profile?.clinic_id, page, pageSize, channelFilter, statusFilter, t],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useRealtimeTable<Record<string, unknown>>({
    table: 'notifications',
    filter: profile?.clinic_id ? `clinic_id=eq.${profile.clinic_id}` : undefined,
    enabled: Boolean(profile?.clinic_id),
    debounceMs: 500,
    onChange: (payload) => {
      if (payload.eventType === 'UPDATE' && payload.new?.id) {
        const updatedId = String(payload.new.id);
        setNotifications((prev) =>
          prev.map((n) =>
            n.id === updatedId
              ? {
                  ...n,
                  status: typeof payload.new?.status === 'string' ? payload.new.status : n.status,
                  is_read: typeof payload.new?.is_read === 'boolean' ? payload.new.is_read : n.is_read,
                }
              : n,
          ),
        );
        return;
      }
      void load(true);
    },
  });

  useLocalRealtimeEvent('notifications', () => void load(true));

  const openSendModal = async () => {
    setSendModalOpen(true);
    if (patients.length === 0) {
      const [patRes, tplRes] = await Promise.all([
        fetch('/api/patients?page_size=100').then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/communication/templates?page_size=50').then((r) => r.json()).catch(() => ({ data: [] })),
      ]);
      setPatients(Array.isArray(patRes.data) ? patRes.data : []);
      setTemplates(Array.isArray(tplRes.data) ? tplRes.data : []);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientId) return;
    setSending(true);
    try {
      const res = await fetch('/api/communication/notifications/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patient_id: patientId,
          channel,
          ...(templateId ? { template_id: templateId } : {}),
          ...(customTitle.trim() ? { title: customTitle.trim() } : {}),
          ...(customBody.trim() ? { body: customBody.trim() } : {}),
        }),
      });
      const json = (await res.json()) as { message?: string };
      if (!res.ok) {
        setToast({ open: true, title: json.message ?? t('common.error'), variant: 'error' });
        return;
      }
      setSendModalOpen(false);
      setCustomTitle('');
      setCustomBody('');
      setTemplateId('');
      setToast({ open: true, title: t('communication.notifications.sentSuccess'), variant: 'success' });
      emitLocalRealtimeEvent('notifications');
      void load();
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setSending(false);
    }
  };

  const handleMarkRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
    await fetch(`/api/communication/notifications/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_read: true }),
    }).catch(() => {});
    emitLocalRealtimeEvent('notifications', { id });
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
    await fetch('/api/communication/notifications/read-all', { method: 'POST' }).catch(() => {});
    emitLocalRealtimeEvent('notifications', { all: true });
  };

  const handleRetryNotification = async (id: string) => {
    setRetryingId(id);
    try {
      const res = await fetch(`/api/communication/notifications/${id}`, { method: 'POST' });
      const json = (await res.json()) as { message?: string };
      if (!res.ok) {
        setToast({ open: true, title: json.message ?? t('common.error'), variant: 'error' });
      } else {
        setToast({ open: true, title: t('communication.notifications.sentSuccess'), variant: 'success' });
      }
      emitLocalRealtimeEvent('notifications');
      void load();
    } finally {
      setRetryingId(null);
    }
  };

  const handleRetryJob = async (jobId: string) => {
    setRetryingId(jobId);
    try {
      const res = await fetch(`/api/communication/jobs/${jobId}/retry`, { method: 'POST' });
      if (res.ok) {
        setToast({ open: true, title: t('common.saved'), variant: 'success' });
        void load();
      } else {
        setToast({ open: true, title: t('common.error'), variant: 'error' });
      }
    } finally {
      setRetryingId(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const formatDate = (iso: string | null) => {
    if (!iso) return '—';
    return new Date(iso).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              {t('communication.notifications.title')}
            </h1>
            {unreadCount > 0 && (
              <Badge variant="primary">
                {unreadCount} {t('communication.notifications.unread')}
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t('communication.notifications.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {unreadCount > 0 && (
            <Button type="button" variant="secondary" size="sm" onClick={() => void handleMarkAllRead()}>
              <CheckCheck className="me-1.5 h-4 w-4" />
              {t('communication.notifications.markAllRead')}
            </Button>
          )}
          <Button type="button" size="sm" onClick={() => void openSendModal()}>
            <Send className="me-1.5 h-4 w-4" />
            {t('communication.notifications.send')}
          </Button>
        </div>
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={channelFilter === '' ? 'primary' : 'secondary'}
            onClick={() => {
              setChannelFilter('');
              setPage(1);
            }}
          >
            {t('common.all')}
          </Button>
          {['email', 'sms', 'whatsapp'].map((ch) => (
            <Button
              key={ch}
              type="button"
              size="sm"
              variant={channelFilter === ch ? 'primary' : 'secondary'}
              onClick={() => {
                setChannelFilter(ch);
                setPage(1);
              }}
            >
              {t(`communication.channel.${ch}`)}
            </Button>
          ))}
          <span className="mx-1 h-6 w-px bg-slate-200 dark:bg-slate-800" />
          {['', 'pending', 'sent', 'delivered', 'failed'].map((st) => (
            <Button
              key={st || 'all-status'}
              type="button"
              size="sm"
              variant={statusFilter === st ? 'primary' : 'secondary'}
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
            >
              {st === '' ? t('common.all') : t(`communication.notifications.status.${st}`)}
            </Button>
          ))}
        </div>

        {loading ? (
          <TableSkeleton rows={6} />
        ) : notifications.length === 0 ? (
          <EmptyState
            title={t('communication.notifications.empty')}
            description={t('communication.notifications.emptyDesc')}
            action={{
              label: t('communication.notifications.send'),
              onClick: () => void openSendModal(),
              icon: <Send className="h-4 w-4" />,
            }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-start text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:text-slate-500">
                  <th className="pb-3 pe-4 font-medium">{t('communication.notifications.cols.channel')}</th>
                  <th className="pb-3 pe-4 font-medium">{t('communication.notifications.cols.message')}</th>
                  <th className="pb-3 pe-4 font-medium">{t('communication.notifications.cols.patient')}</th>
                  <th className="pb-3 pe-4 font-medium">{t('communication.notifications.cols.status')}</th>
                  <th className="pb-3 pe-4 font-medium">{t('communication.notifications.cols.sentAt')}</th>
                  <th className="pb-3 pe-4 font-medium">{t('communication.notifications.cols.provider')}</th>
                  <th className="pb-3 text-end font-medium" />
                </tr>
              </thead>
              <tbody>
                {notifications.map((n) => (
                  <tr
                    key={n.id}
                    className={`border-b border-slate-100 last:border-0 dark:border-slate-800/70 ${
                      !n.is_read ? 'bg-[#0E7A8B]/[0.03] dark:bg-[#0E7A8B]/[0.07]' : ''
                    }`}
                  >
                    <td className="py-3 pe-4">
                      <Badge variant={n.channel === 'whatsapp' ? 'success' : n.channel === 'email' ? 'primary' : 'default'}>
                        {t(`communication.channel.${n.channel}`)}
                      </Badge>
                    </td>
                    <td className="max-w-[280px] py-3 pe-4">
                      <p className="truncate font-medium text-slate-900 dark:text-white">{n.title}</p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">{n.body}</p>
                      {n.templates?.code && (
                        <p className="truncate font-mono text-[11px] text-slate-400">{n.templates.code}</p>
                      )}
                    </td>
                    <td className="py-3 pe-4 text-slate-700 dark:text-slate-300">
                      {n.appointments?.patients?.name ?? '—'}
                    </td>
                    <td className="py-3 pe-4">
                      <Badge variant={STATUS_VARIANTS[n.status] ?? 'default'}>
                        {t(`communication.notifications.status.${n.status}`)}
                      </Badge>
                      {n.error_message && (
                        <p className="mt-1 max-w-[200px] truncate text-xs text-red-600 dark:text-red-400" title={n.error_message}>
                          {n.error_message}
                        </p>
                      )}
                    </td>
                    <td className="py-3 pe-4 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {formatDate(n.sent_at ?? n.created_at)}
                    </td>
                    <td className="py-3 pe-4 text-xs text-slate-500 dark:text-slate-400">{n.provider ?? '—'}</td>
                    <td className="py-3 text-end">
                      <div className="flex justify-end gap-1.5">
                        {!n.is_read && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => void handleMarkRead(n.id)}
                            title={t('communication.notifications.markRead')}
                          >
                            <Check className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {n.status === 'failed' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            loading={retryingId === n.id}
                            onClick={() => void handleRetryNotification(n.id)}
                          >
                            <RotateCcw className="me-1 h-3.5 w-3.5" />
                            {t('communication.notifications.retry')}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && notifications.length > 0 && (
          <div className="mt-4 flex items-center justify-between">
            <p className="text-xs tabular-nums text-slate-400">
              {t('common.page')} {page} / {totalPages} — {total} {t('common.total')}
            </p>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                <ChevronRight className="h-4 w-4 rtl:rotate-180" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      {failedJobs.length > 0 && (
        <Card title={t('communication.notifications.failedJobs')}>
          <div className="space-y-2">
            {failedJobs.map((job) => (
              <div
                key={job.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/50 p-3 dark:border-red-900/40 dark:bg-red-950/20"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{job.type}</p>
                    <p className="truncate text-xs text-red-600 dark:text-red-400">{job.last_error || 'Delivery error'}</p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={retryingId === job.id}
                  onClick={() => void handleRetryJob(job.id)}
                >
                  <RotateCcw className="me-1.5 h-3.5 w-3.5" />
                  {t('communication.notifications.retryJob')}
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Modal
        open={sendModalOpen}
        onOpenChange={setSendModalOpen}
        title={t('communication.notifications.sendModalTitle')}
      >
        <form onSubmit={handleSend} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {t('communication.notifications.patient')}
            </label>
            <select
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              required
              className="form-input h-10 w-full text-sm"
            >
              <option value="">{t('communication.notifications.selectPatient')}</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.phone ? `(${p.phone})` : p.email ? `(${p.email})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {t('communication.templates.channel')}
              </label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as 'whatsapp' | 'sms' | 'email')}
                className="form-input h-10 w-full text-sm"
              >
                <option value="whatsapp">{t('communication.channel.whatsapp')}</option>
                <option value="sms">{t('communication.channel.sms')}</option>
                <option value="email">{t('communication.channel.email')}</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {t('communication.notifications.template')}
              </label>
              <select
                value={templateId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setTemplateId(nextId);
                  const tpl = templates.find((item) => item.id === nextId);
                  if (tpl) {
                    if (tpl.subject) setCustomTitle(tpl.subject);
                    setCustomBody(tpl.body);
                  }
                }}
                className="form-input h-10 w-full text-sm"
              >
                <option value="">{t('communication.notifications.customMessage')}</option>
                {templates
                  .filter((tpl) => tpl.channel === channel)
                  .map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.code}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {t('communication.notifications.titleLabel')}
            </label>
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Appointment update"
              className="form-input h-10 w-full text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {t('communication.notifications.bodyLabel')}
            </label>
            <textarea
              rows={4}
              value={customBody}
              onChange={(e) => setCustomBody(e.target.value)}
              required={!templateId}
              className="form-input w-full py-2.5 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setSendModalOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={sending}>
              <Send className="me-1.5 h-4 w-4" />
              {sending ? t('communication.notifications.sending') : t('communication.notifications.send')}
            </Button>
          </div>
        </form>
      </Modal>

      <Toast
        open={toast.open}
        title={toast.title}
        variant={toast.variant}
        onOpenChange={() => setToast({ open: false, title: '' })}
      />
    </div>
  );
}

export default function NotificationsPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={6} />}>
      <NotificationsContent />
    </Suspense>
  );
}
