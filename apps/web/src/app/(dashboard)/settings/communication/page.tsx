'use client';

import { useEffect, useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/providers/AuthProvider';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Toast } from '@/components/ui/Toast';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { Bell, MessageCircle } from 'lucide-react';

interface Settings {
  reminder_enabled: boolean;
  reminder_lead_times: number[];
  reminder_channels: string[];
  send_confirmation: boolean;
  send_cancellation: boolean;
  send_reschedule: boolean;
}

interface WhatsAppConfig {
  phone_number_id: string | null;
  business_account_id: string | null;
  api_key: string | null;
  is_active: boolean;
}

const LEAD_TIME_OPTIONS = [
  { value: 60, label: '1h' },
  { value: 120, label: '2h' },
  { value: 720, label: '12h' },
  { value: 1440, label: '24h' },
  { value: 2880, label: '48h' },
  { value: 10080, label: '1w' },
];

export default function CommunicationSettingsPage() {
  const t = useTranslations();
  const { profile } = useAuth();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [whatsapp, setWhatsapp] = useState<WhatsAppConfig | null>(null);
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const load = useCallback(async () => {
    if (!profile?.clinic_id) return;
    try {
      const [settingsRes, whatsappRes] = await Promise.all([
        fetch('/api/communication/settings'),
        fetch('/api/communication/whatsapp'),
      ]);
      setSettings((await settingsRes.json()) as Settings);
      setWhatsapp((await whatsappRes.json()) as WhatsAppConfig);
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [profile, t]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleLeadTime = (minutes: number) => {
    setSettings((prev) => {
      if (!prev) return prev;
      const exists = prev.reminder_lead_times.includes(minutes);
      return {
        ...prev,
        reminder_lead_times: exists
          ? prev.reminder_lead_times.filter((m) => m !== minutes)
          : [...prev.reminder_lead_times, minutes].sort((a, b) => a - b),
      };
    });
  };

  const toggleChannel = (channel: string) => {
    setSettings((prev) => {
      if (!prev) return prev;
      const exists = prev.reminder_channels.includes(channel);
      return {
        ...prev,
        reminder_channels: exists
          ? prev.reminder_channels.filter((c) => c !== channel)
          : [...prev.reminder_channels, channel],
      };
    });
  };

  const saveSettings = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      const res = await fetch('/api/communication/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ open: true, title: data.message ?? t('common.error'), variant: 'error' });
        return;
      }
      setSettings(data);
      setToast({ open: true, title: t('common.saved'), variant: 'success' });
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const saveWhatsapp = async () => {
    if (!whatsapp) return;
    setSaving(true);
    try {
      const res = await fetch('/api/communication/whatsapp', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(whatsapp),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ open: true, title: data.message ?? t('common.error'), variant: 'error' });
        return;
      }
      setWhatsapp(data);
      setToast({ open: true, title: t('common.saved'), variant: 'success' });
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">{t('communication.settings.title')}</h1>
        <p className="mt-1 text-sm text-[#64748B]">{t('communication.settings.subtitle')}</p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title={t('communication.settings.remindersTitle')}>
          {settings && (
            <div className="space-y-6">
              <label className="flex cursor-pointer items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-[#0F172A]">{t('communication.settings.enableReminders')}</p>
                  <p className="text-xs text-[#64748B]">{t('communication.settings.enableRemindersDesc')}</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.reminder_enabled}
                  onChange={(e) => setSettings({ ...settings, reminder_enabled: e.target.checked })}
                  className="h-5 w-5 accent-[#2563EB]"
                />
              </label>

              <div>
                <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-[#0F172A]">
                  <Bell className="h-4 w-4 text-[#2563EB]" />
                  {t('communication.settings.leadTimes')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {LEAD_TIME_OPTIONS.map((opt) => {
                    const selected = settings.reminder_lead_times.includes(opt.value);
                    return (
                      <button
                        key={opt.value}
                        onClick={() => toggleLeadTime(opt.value)}
                        className={`rounded-xl border px-3 py-1.5 text-sm transition-colors ${
                          selected ? 'border-[#2563EB] bg-[#2563EB]/5 text-[#2563EB]' : 'border-[#E2E8F0] text-[#64748B] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-2 text-sm font-medium text-[#0F172A]">{t('communication.settings.channels')}</p>
                <div className="flex flex-wrap gap-2">
                  {['email', 'sms', 'whatsapp'].map((ch) => {
                    const selected = settings.reminder_channels.includes(ch);
                    return (
                      <button
                        key={ch}
                        onClick={() => toggleChannel(ch)}
                        className={`rounded-xl border px-3 py-1.5 text-sm transition-colors ${
                          selected ? 'border-[#2563EB] bg-[#2563EB]/5 text-[#2563EB]' : 'border-[#E2E8F0] text-[#64748B] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        {t(`communication.channel.${ch}`)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 border-t border-[#F1F5F9] pt-4">
                {[
                  { key: 'send_confirmation', label: t('communication.settings.sendConfirmation') },
                  { key: 'send_cancellation', label: t('communication.settings.sendCancellation') },
                  { key: 'send_reschedule', label: t('communication.settings.sendReschedule') },
                ].map((item) => (
                  <label key={item.key} className="flex cursor-pointer items-center justify-between">
                    <span className="text-sm text-[#334155]">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(settings[item.key as keyof Settings])}
                      onChange={(e) => setSettings({ ...settings, [item.key]: e.target.checked })}
                      className="h-4 w-4 accent-[#2563EB]"
                    />
                  </label>
                ))}
              </div>

              <Button onClick={saveSettings} loading={saving}>
                {t('common.save')}
              </Button>
            </div>
          )}
        </Card>

        <Card title={t('communication.settings.whatsappTitle')}>
          {whatsapp && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <MessageCircle className="h-5 w-5 text-[#16A34A]" />
                <Badge variant={whatsapp.is_active ? 'success' : 'default'}>
                  {whatsapp.is_active ? t('common.active') : t('common.inactive')}
                </Badge>
                <button
                  onClick={() => setWhatsapp({ ...whatsapp, is_active: !whatsapp.is_active })}
                  className="ml-auto text-xs text-[#2563EB] hover:underline"
                >
                  {whatsapp.is_active ? t('communication.settings.deactivate') : t('communication.settings.activate')}
                </button>
              </div>

              <div className="space-y-3">
                <label className="block">
                  <span className="text-sm font-medium text-[#0F172A]">{t('communication.settings.phoneNumberId')}</span>
                  <input
                    value={whatsapp.phone_number_id ?? ''}
                    onChange={(e) => setWhatsapp({ ...whatsapp, phone_number_id: e.target.value || null })}
                    placeholder="123456789012345"
                    className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-[#0F172A]">{t('communication.settings.businessAccountId')}</span>
                  <input
                    value={whatsapp.business_account_id ?? ''}
                    onChange={(e) => setWhatsapp({ ...whatsapp, business_account_id: e.target.value || null })}
                    placeholder="WA Business Account ID"
                    className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-[#0F172A]">{t('communication.settings.whatsappToken')}</span>
                  <input
                    type="password"
                    value={whatsapp.api_key ?? ''}
                    onChange={(e) => setWhatsapp({ ...whatsapp, api_key: e.target.value || null })}
                    placeholder="••••••••"
                    className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                  <span className="mt-1 block text-xs text-[#94A3B8]">{t('communication.settings.whatsappTokenDesc')}</span>
                </label>
              </div>

              <Button variant="secondary" onClick={saveWhatsapp} loading={saving}>
                {t('common.save')}
              </Button>

              <div className="rounded-xl bg-[#F8FAFC] p-4 text-xs text-[#64748B]">
                <p className="font-medium text-[#0F172A]">{t('communication.settings.webhookUrl')}</p>
                <code className="mt-1 block break-all rounded bg-white p-2 ring-1 ring-[#E2E8F0]">
                  {typeof window !== 'undefined' ? `${window.location.origin}/api/communication/webhooks/whatsapp` : ''}
                </code>
                <p className="mt-2">{t('communication.settings.webhookDesc')}</p>
              </div>
            </div>
          )}
        </Card>
      </div>

      <Toast open={toast.open} title={toast.title} variant={toast.variant} onOpenChange={() => setToast({ open: false, title: '' })} />
    </div>
  );
}
