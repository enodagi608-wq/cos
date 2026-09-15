'use client';

import { useEffect, useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/providers/AuthProvider';
import { useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Toast } from '@/components/ui/Toast';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface Notification {
  id: string;
  channel: string;
  title: string;
  body: string;
  status: string;
  provider: string | null;
  error_message: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  created_at: string;
  templates: { code: string; channel: string } | null;
  appointments: { patients: { name: string } | null } | null;
}

interface ListResponse {
  data: Notification[];
  total: number;
  page: number;
  page_size: number;
}

const STATUS_VARIANTS: Record<string, 'default' | 'success' | 'warning' | 'danger' | 'primary' | 'purple'> = {
  pending: 'default',
  sent: 'primary',
  delivered: 'success',
  read: 'purple',
  failed: 'danger',
};

export default function NotificationsPage() {
  const t = useTranslations();
  const { profile } = useAuth();
  const searchParams = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [channelFilter, setChannelFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') ?? '');
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'error' }>({ open: false, title: '' });

  const load = useCallback(async () => {
    if (!profile?.clinic_id) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
      if (channelFilter) params.set('channel', channelFilter);
      if (statusFilter) params.set('status', statusFilter);
      const res = await fetch(`/api/communication/notifications?${params}`);
      const data = (await res.json()) as ListResponse;
      setNotifications(data.data ?? []);
      setTotal(data.total ?? 0);
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [profile, page, pageSize, channelFilter, statusFilter, t]);

  useEffect(() => {
    load();
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const formatDate = (iso: string | null) => {
    if (!iso) return '—';
    return new Date(iso).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">{t('communication.notifications.title')}</h1>
        <p className="mt-1 text-sm text-[#64748B]">{t('communication.notifications.subtitle')}</p>
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap gap-2">
          <Button size="sm" variant={channelFilter === '' ? 'primary' : 'secondary'} onClick={() => setChannelFilter('')}>
            {t('common.all')}
          </Button>
          {['email', 'sms', 'whatsapp'].map((ch) => (
            <Button key={ch} size="sm" variant={channelFilter === ch ? 'primary' : 'secondary'} onClick={() => setChannelFilter(ch)}>
              {t(`communication.channel.${ch}`)}
            </Button>
          ))}
          <span className="mx-2 h-6 w-px bg-[#E2E8F0]" />
          {['', 'pending', 'sent', 'delivered', 'failed'].map((st) => (
            <Button key={st || 'all-status'} size="sm" variant={statusFilter === st ? 'primary' : 'secondary'} onClick={() => setStatusFilter(st)}>
              {st === '' ? t('common.all') : t(`communication.notifications.status.${st}`)}
            </Button>
          ))}
        </div>

        {loading ? (
          <TableSkeleton rows={6} />
        ) : notifications.length === 0 ? (
          <EmptyState title={t('communication.notifications.empty')} description={t('communication.notifications.emptyDesc')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-xs uppercase tracking-wide text-[#94A3B8]">
                  <th className="pb-3 pr-4 font-medium">{t('communication.notifications.cols.channel')}</th>
                  <th className="pb-3 pr-4 font-medium">{t('communication.notifications.cols.message')}</th>
                  <th className="pb-3 pr-4 font-medium">{t('communication.notifications.cols.patient')}</th>
                  <th className="pb-3 pr-4 font-medium">{t('communication.notifications.cols.status')}</th>
                  <th className="pb-3 pr-4 font-medium">{t('communication.notifications.cols.sentAt')}</th>
                  <th className="pb-3 font-medium">{t('communication.notifications.cols.provider')}</th>
                </tr>
              </thead>
              <tbody>
                {notifications.map((n) => (
                  <tr key={n.id} className="border-b border-[#F1F5F9] last:border-0">
                    <td className="py-3 pr-4">
                      <Badge variant={n.channel === 'whatsapp' ? 'success' : n.channel === 'email' ? 'primary' : 'default'}>
                        {t(`communication.channel.${n.channel}`)}
                      </Badge>
                    </td>
                    <td className="max-w-[280px] py-3 pr-4">
                      <p className="truncate font-medium text-[#0F172A]">{n.title}</p>
                      {n.templates?.code && <p className="truncate font-mono text-xs text-[#94A3B8]">{n.templates.code}</p>}
                    </td>
                    <td className="py-3 pr-4 text-[#334155]">{n.appointments?.patients?.name ?? '—'}</td>
                    <td className="py-3 pr-4">
                      <Badge variant={STATUS_VARIANTS[n.status] ?? 'default'}>{t(`communication.notifications.status.${n.status}`)}</Badge>
                      {n.error_message && <p className="mt-1 max-w-[200px] truncate text-xs text-[#DC2626]" title={n.error_message}>{n.error_message}</p>}
                    </td>
                    <td className="py-3 pr-4 text-xs text-[#64748B]">{formatDate(n.sent_at ?? n.created_at)}</td>
                    <td className="py-3 text-xs text-[#64748B]">{n.provider ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && notifications.length > 0 && (
          <div className="mt-4 flex items-center justify-between">
            <p className="text-xs text-[#94A3B8]">
              {t('common.page')} {page} / {totalPages} — {total} {t('common.total')}
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Toast open={toast.open} title={toast.title} variant={toast.variant} onOpenChange={() => setToast({ open: false, title: '' })} />
    </div>
  );
}
