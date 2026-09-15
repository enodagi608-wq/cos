'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useAuth } from '@/providers/AuthProvider';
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

  useEffect(() => {
    if (!profile?.clinic_id) return;
    Promise.all([
      fetch('/api/communication/notifications?page_size=1').then((r) => r.json()),
      fetch('/api/communication/notifications?status=failed&page_size=1').then((r) => r.json()),
      fetch('/api/communication/jobs?status=pending&page_size=1').then((r) => r.json()),
      fetch('/api/communication/conversations?status=active&page_size=1').then((r) => r.json()),
    ])
      .then(([sent, failed, jobs, convs]) => {
        setStats({
          sent: sent.total ?? 0,
          failed: failed.total ?? 0,
          pending_jobs: jobs.total ?? 0,
          conversations: convs.total ?? 0,
        });
      })
      .catch(() => setToast({ open: true, title: t('common.error'), variant: 'error' }))
      .finally(() => setLoading(false));
  }, [profile, t]);

  const cards = [
    {
      label: t('communication.hub.sent'),
      value: stats?.sent ?? 0,
      icon: CheckCircle2,
      color: 'text-[#16A34A]',
      href: '/communication/notifications',
    },
    {
      label: t('communication.hub.failed'),
      value: stats?.failed ?? 0,
      icon: XCircle,
      color: 'text-[#DC2626]',
      href: '/communication/notifications?status=failed',
    },
    {
      label: t('communication.hub.pendingJobs'),
      value: stats?.pending_jobs ?? 0,
      icon: Clock,
      color: 'text-[#D97706]',
      href: '/communication/notifications',
    },
    {
      label: t('communication.hub.conversations'),
      value: stats?.conversations ?? 0,
      icon: MessageSquareText,
      color: 'text-[#2563EB]',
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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">{t('communication.title')}</h1>
          <p className="mt-1 text-sm text-[#64748B]">{t('communication.hub.subtitle')}</p>
        </div>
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
                <Card className="transition-shadow hover:shadow-md">
                  <div className="flex items-center gap-4">
                    <div className={`flex h-11 w-11 items-center justify-center rounded-xl bg-[#F8FAFC] ${card.color}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-2xl font-bold text-[#0F172A]">{card.value}</div>
                      <div className="text-xs text-[#64748B]">{card.label}</div>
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
              <Card className="transition-shadow hover:shadow-md">
                <div className="flex items-start gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2563EB]/10 text-[#2563EB]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-[#0F172A]">{section.title}</h3>
                    <p className="mt-1 text-sm text-[#64748B]">{section.description}</p>
                  </div>
                </div>
              </Card>
            </Link>
          );
        })}
      </div>

      <Card>
        <div className="flex items-center gap-3">
          <Send className="h-5 w-5 text-[#2563EB]" />
          <div className="flex-1">
            <p className="text-sm font-medium text-[#0F172A]">{t('communication.hub.providerStatus')}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge variant="default">{t('communication.channel.email')}</Badge>
              <Badge variant="default">{t('communication.channel.sms')}</Badge>
              <Badge variant="default">{t('communication.channel.whatsapp')}</Badge>
            </div>
          </div>
          <FileText className="h-5 w-5 text-[#94A3B8]" />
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
