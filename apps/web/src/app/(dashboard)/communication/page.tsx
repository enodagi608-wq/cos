'use client';

import { useEffect, useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useAuth } from '@/providers/AuthProvider';
import { useRealtimeTables, useLocalRealtimeEvent } from '@/lib/realtime/useRealtimeChannel';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Toast } from '@/components/ui/Toast';
import { CardSkeleton } from '@/components/ui/Skeleton';
import {
  MessageSquareText,
  FileText,
  Bell,
  Send,
  CheckCircle2,
  XCircle,
  Clock,
  LayoutTemplate,
  Settings2,
} from 'lucide-react';

export default function CommunicationPage() {
  const t = useTranslations();
  const { profile } = useAuth();
  const [stats, setStats] = useState<{ sent: number; failed: number; pending_jobs: number; conversations: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const loadStats = useCallback(
    async (silent = false) => {
      if (!profile?.clinic_id) {
        setLoading(false);
        return;
      }
      try {
        const [sent, failed, jobs, convs] = await Promise.all([
          fetch('/api/communication/notifications?page_size=1', { cache: 'no-store' }).then((r) => r.json()),
          fetch('/api/communication/notifications?status=failed&page_size=1', { cache: 'no-store' }).then((r) => r.json()),
          fetch('/api/communication/jobs?status=pending&page_size=1', { cache: 'no-store' }).then((r) => r.json()),
          fetch('/api/communication/conversations?status=active&page_size=1', { cache: 'no-store' }).then((r) => r.json()),
        ]);
        setStats({
          sent: sent.total ?? 0,
          failed: failed.total ?? 0,
          pending_jobs: jobs.total ?? 0,
          conversations: convs.total ?? 0,
        });
      } catch {
        if (!silent) {
          setToast({ open: true, title: t('common.error'), variant: 'error' });
        }
      } finally {
        setLoading(false);
      }
    },
    [profile?.clinic_id, t],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadStats(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadStats]);

  useRealtimeTables({
    channelKey: `comm-hub:${profile?.clinic_id ?? 'none'}`,
    enabled: Boolean(profile?.clinic_id),
    debounceMs: 1200,
    tables: [
      {
        table: 'notifications',
        filter: profile?.clinic_id ? `clinic_id=eq.${profile.clinic_id}` : undefined,
      },
      {
        table: 'conversations',
        filter: profile?.clinic_id ? `clinic_id=eq.${profile.clinic_id}` : undefined,
      },
    ],
    onChange: () => void loadStats(true),
  });

  useLocalRealtimeEvent('notifications', () => void loadStats(true));

  const cards = [
    {
      label: t('communication.hub.sent'),
      value: stats?.sent ?? 0,
      icon: CheckCircle2,
      color: 'text-emerald-600 dark:text-emerald-400',
      href: '/communication/notifications',
    },
    {
      label: t('communication.hub.failed'),
      value: stats?.failed ?? 0,
      icon: XCircle,
      color: 'text-red-600 dark:text-red-400',
      href: '/communication/notifications?status=failed',
    },
    {
      label: t('communication.hub.pendingJobs'),
      value: stats?.pending_jobs ?? 0,
      icon: Clock,
      color: 'text-amber-600 dark:text-amber-400',
      href: '/communication/notifications',
    },
    {
      label: t('communication.hub.conversations'),
      value: stats?.conversations ?? 0,
      icon: MessageSquareText,
      color: 'text-[#0E7A8B] dark:text-[#3FA7B6]',
      href: '/communication/chat',
    },
  ];

  const sections = [
    {
      href: '/communication/templates',
      icon: LayoutTemplate,
      title: t('communication.hub.templates'),
      description: t('communication.hub.templatesDesc'),
    },
    {
      href: '/communication/notifications',
      icon: Bell,
      title: t('communication.hub.notifications'),
      description: t('communication.hub.notificationsDesc'),
    },
    {
      href: '/communication/chat',
      icon: MessageSquareText,
      title: t('communication.hub.chat'),
      description: t('communication.hub.chatDesc'),
    },
    {
      href: '/settings/communication',
      icon: Settings2,
      title: t('communication.hub.settings'),
      description: t('communication.hub.settingsDesc'),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('communication.title')}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('communication.hub.subtitle')}</p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <Link key={card.label} href={card.href}>
                <Card className="transition-all hover:border-slate-300 hover:shadow-sm dark:hover:border-slate-700">
                  <div className="flex items-center gap-4">
                    <div className={`flex h-11 w-11 items-center justify-center rounded-xl bg-slate-50 dark:bg-slate-800 ${card.color}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{card.value}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{card.label}</div>
                    </div>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {sections.map((section) => {
          const Icon = section.icon;
          return (
            <Link key={section.href} href={section.href}>
              <Card className="transition-all hover:border-slate-300 hover:shadow-sm dark:hover:border-slate-700">
                <div className="flex items-start gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0E7A8B]/10 text-[#0E7A8B] dark:text-[#3FA7B6]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900 dark:text-white">{section.title}</h3>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{section.description}</p>
                  </div>
                </div>
              </Card>
            </Link>
          );
        })}
      </div>

      <Card>
        <div className="flex items-center gap-3">
          <Send className="h-5 w-5 text-[#0E7A8B] dark:text-[#3FA7B6]" />
          <div className="flex-1">
            <p className="text-sm font-medium text-slate-900 dark:text-white">{t('communication.hub.providerStatus')}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge variant="default">{t('communication.channel.email')}</Badge>
              <Badge variant="default">{t('communication.channel.sms')}</Badge>
              <Badge variant="default">{t('communication.channel.whatsapp')}</Badge>
            </div>
          </div>
          <FileText className="h-5 w-5 text-slate-400" />
        </div>
      </Card>

      <Toast
        open={toast.open}
        title={toast.title}
        variant={toast.variant}
        onOpenChange={() => setToast({ open: false, title: '' })}
      />
    </div>
  );
}
