'use client';

import { useEffect, useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { usePermissions } from '@/lib/permissions/usePermissions';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Toast } from '@/components/ui/Toast';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { extractVariables } from '@cos/communication';
import { Plus, Search, Mail, MessageCircle, Smartphone, Pencil, Eye } from 'lucide-react';

interface Template {
  id: string;
  code: string;
  channel: string;
  subject: string | null;
  body: string;
  variables: string[];
  is_active: boolean;
  clinic_id: string | null;
}

interface ListResponse {
  data: Template[];
  total: number;
}

const CHANNEL_META: Record<string, { icon: typeof Mail; color: string; label: string }> = {
  email: { icon: Mail, color: 'text-[#2563EB]', label: 'email' },
  sms: { icon: Smartphone, color: 'text-[#16A34A]', label: 'sms' },
  whatsapp: { icon: MessageCircle, color: 'text-[#16A34A]', label: 'whatsapp' },
  push: { icon: Eye, color: 'text-[#8B5CF6]', label: 'push' },
};

export default function TemplatesPage() {
  const t = useTranslations();
  const router = useRouter();
  const { profile } = useAuth();
  const { can } = usePermissions();

  const [loading, setLoading] = useState(true);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState('');
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const canManage = can.manage('communication');

  const loadTemplates = useCallback(async () => {
    if (!profile?.clinic_id) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ page_size: '500' });
      if (channelFilter) params.set('channel', channelFilter);
      const res = await fetch(`/api/communication/templates?${params}`);
      const data = (await res.json()) as ListResponse;
      setTemplates(data.data ?? []);
      setTotal(data.total ?? 0);
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [profile, channelFilter, t]);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  const visible = templates.filter(
    (tp) => !search || tp.code.includes(search.toLowerCase()) || (tp.subject ?? '').toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">{t('communication.templates.title')}</h1>
          <p className="mt-1 text-sm text-[#64748B]">{t('communication.templates.subtitle')}</p>
        </div>
        {canManage && (
          <Button onClick={() => router.push('/communication/templates/new')}>
            <Plus className="mr-2 h-4 w-4" />
            {t('communication.templates.new')}
          </Button>
        )}
      </div>

      <Card>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('communication.templates.search')}
              className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>
          <div className="flex gap-2">
            {['', 'email', 'sms', 'whatsapp'].map((ch) => (
              <Button
                key={ch || 'all'}
                size="sm"
                variant={channelFilter === ch ? 'primary' : 'secondary'}
                onClick={() => setChannelFilter(ch)}
              >
                {ch === '' ? t('common.all') : t(`communication.channel.${ch}`)}
              </Button>
            ))}
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={6} />
        ) : visible.length === 0 ? (
          <EmptyState title={t('communication.templates.empty')} description={t('communication.templates.emptyDesc')} />
        ) : (
          <div className="space-y-3">
            {visible.map((template) => {
              const meta = CHANNEL_META[template.channel] ?? CHANNEL_META.email!;
              const Icon = meta.icon;
              const variables = template.variables ?? extractVariables(template.body);
              return (
                <div
                  key={template.id}
                  className="flex flex-col gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <div className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white ${meta.color}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-[#0F172A]">{template.code}</span>
                        <Badge variant={template.is_active ? 'success' : 'default'}>
                          {template.is_active ? t('common.active') : t('common.inactive')}
                        </Badge>
                        {template.clinic_id === null && <Badge variant="primary">{t('communication.templates.system')}</Badge>}
                      </div>
                      {template.subject && <p className="mt-1 text-sm text-[#64748B]">{template.subject}</p>}
                      <p className="mt-1 line-clamp-1 text-xs text-[#94A3B8]">{template.body}</p>
                      {variables.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {variables.map((v) => (
                            <span key={v} className="rounded bg-[#E2E8F0] px-1.5 py-0.5 font-mono text-[10px] text-[#64748B]">
                              {'{{'}{v}{'}}'}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  {canManage && template.clinic_id !== null && (
                    <Button size="sm" variant="outline" onClick={() => router.push(`/communication/templates/${template.id}/edit`)}>
                      <Pencil className="mr-1 h-3.5 w-3.5" />
                      {t('common.edit')}
                    </Button>
                  )}
                </div>
              );
            })}
            <p className="pt-2 text-xs text-[#94A3B8]">
              {t('communication.templates.count').replace('{count}', String(total))}
            </p>
          </div>
        )}
      </Card>

      <Link href="/communication" className="text-sm text-[#2563EB] hover:underline">
        ← {t('common.back')}
      </Link>

      <Toast open={toast.open} title={toast.title} variant={toast.variant} onOpenChange={() => setToast({ open: false, title: '' })} />
    </div>
  );
}
