'use client';

import { useEffect, useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/providers/AuthProvider';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Toast } from '@/components/ui/Toast';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { Bell, MessageCircle, MessageSquare, Send } from 'lucide-react';

interface Settings {
  reminder_enabled: boolean;
  reminder_lead_times: number[];
  reminder_channels: string[];
  send_confirmation: boolean;
  send_cancellation: boolean;
  send_reschedule: boolean;
  send_status_sms: boolean;
  send_status_whatsapp: boolean;
}

interface WhatsAppConfig {
  whatsapp_number: string | null;
  phone_number_id: string | null;
  business_account_id: string | null;
  api_key?: string | null;
  is_active: boolean;
  auto_notify_whatsapp: boolean;
  has_api_key?: boolean;
  has_webhook_secret?: boolean;
}

interface SmsTestStatus {
  twilioConfigured: boolean;
  fromNumberMasked: string | null;
  recipientConfigured: boolean;
  recipientPhoneMasked: string | null;
  recipientSource: 'owner' | 'clinic' | null;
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
  const [sendingTestSms, setSendingTestSms] = useState(false);
  const [sendingTestWhatsapp, setSendingTestWhatsapp] = useState(false);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [whatsapp, setWhatsapp] = useState<WhatsAppConfig | null>(null);
  const [whatsappTokenInput, setWhatsappTokenInput] = useState('');
  const [smsStatus, setSmsStatus] = useState<SmsTestStatus | null>(null);
  const [origin, setOrigin] = useState('');
  const [toast, setToast] = useState<{ open: boolean; title: string; description?: string; variant?: 'success' | 'error' }>({
    open: false,
    title: '',
  });

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const load = useCallback(async () => {
    if (!profile?.clinic_id) {
      setLoading(false);
      return;
    }
    try {
      const [settingsRes, whatsappRes, smsStatusRes] = await Promise.all([
        fetch('/api/communication/settings', { cache: 'no-store' }),
        fetch('/api/communication/whatsapp', { cache: 'no-store' }),
        fetch('/api/communication/sms/test', { cache: 'no-store' }),
      ]);
      if (settingsRes.ok) {
        const s = (await settingsRes.json()) as Settings;
        setSettings({
          reminder_enabled: Boolean(s.reminder_enabled),
          reminder_lead_times: Array.isArray(s.reminder_lead_times) ? s.reminder_lead_times : [],
          reminder_channels: Array.isArray(s.reminder_channels) ? s.reminder_channels : [],
          send_confirmation: Boolean(s.send_confirmation),
          send_cancellation: Boolean(s.send_cancellation),
          send_reschedule: Boolean(s.send_reschedule),
          send_status_sms: s.send_status_sms !== false,
          send_status_whatsapp: s.send_status_whatsapp !== false,
        });
      }
      if (whatsappRes.ok) {
        const wa = (await whatsappRes.json()) as WhatsAppConfig;
        setWhatsapp({
          whatsapp_number: wa.whatsapp_number ?? null,
          phone_number_id: wa.phone_number_id ?? null,
          business_account_id: wa.business_account_id ?? null,
          is_active: Boolean(wa.is_active),
          auto_notify_whatsapp: wa.auto_notify_whatsapp !== false,
          has_api_key: Boolean(wa.has_api_key),
          has_webhook_secret: Boolean(wa.has_webhook_secret),
        });
        setWhatsappTokenInput('');
      }
      if (smsStatusRes.ok) {
        setSmsStatus((await smsStatusRes.json()) as SmsTestStatus);
      }
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [profile?.clinic_id, t]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const toggleLeadTime = (minutes: number) => {
    setSettings((prev) => {
      if (!prev) return prev;
      const list = prev.reminder_lead_times ?? [];
      const exists = list.includes(minutes);
      return {
        ...prev,
        reminder_lead_times: exists
          ? list.filter((m) => m !== minutes)
          : [...list, minutes].sort((a, b) => a - b),
      };
    });
  };

  const toggleChannel = (channel: string) => {
    setSettings((prev) => {
      if (!prev) return prev;
      const list = prev.reminder_channels ?? [];
      const exists = list.includes(channel);
      return {
        ...prev,
        reminder_channels: exists ? list.filter((c) => c !== channel) : [...list, channel],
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
      const payload: Record<string, unknown> = {
        whatsapp_number: whatsapp.whatsapp_number ?? null,
        phone_number_id: whatsapp.phone_number_id ?? null,
        business_account_id: whatsapp.business_account_id ?? null,
        is_active: whatsapp.is_active,
        auto_notify_whatsapp: whatsapp.auto_notify_whatsapp,
      };
      if (whatsappTokenInput.trim().length > 0) {
        payload.api_key = whatsappTokenInput.trim();
      }
      const res = await fetch('/api/communication/whatsapp', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ open: true, title: data.message ?? t('common.error'), variant: 'error' });
        return;
      }
      setWhatsapp({
        whatsapp_number: data.whatsapp_number ?? null,
        phone_number_id: data.phone_number_id ?? null,
        business_account_id: data.business_account_id ?? null,
        is_active: Boolean(data.is_active),
        auto_notify_whatsapp: data.auto_notify_whatsapp !== false,
        has_api_key: Boolean(data.has_api_key),
        has_webhook_secret: Boolean(data.has_webhook_secret),
      });
      setWhatsappTokenInput('');
      setToast({ open: true, title: t('common.saved'), variant: 'success' });
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const sendTestSms = async () => {
    setSendingTestSms(true);
    try {
      const res = await fetch('/api/communication/sms/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        recipientMasked?: string | null;
      };
      if (!res.ok || !data.success) {
        setToast({
          open: true,
          title: t('communication.settings.testSmsFailed'),
          description: data.message ?? t('common.error'),
          variant: 'error',
        });
        return;
      }
      setToast({
        open: true,
        title: t('communication.settings.testSmsSuccess'),
        description: data.recipientMasked
          ? t('communication.settings.testSmsSentTo', { phone: data.recipientMasked })
          : undefined,
        variant: 'success',
      });
    } catch {
      setToast({
        open: true,
        title: t('communication.settings.testSmsFailed'),
        description: t('common.error'),
        variant: 'error',
      });
    } finally {
      setSendingTestSms(false);
    }
  };

  const sendTestWhatsapp = async () => {
    setSendingTestWhatsapp(true);
    try {
      const res = await fetch('/api/communication/whatsapp/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        recipientMasked?: string | null;
      };
      if (!res.ok || !data.success) {
        setToast({
          open: true,
          title: t('communication.settings.testWhatsappFailed'),
          description: data.message ?? t('common.error'),
          variant: 'error',
        });
        return;
      }
      setToast({
        open: true,
        title: t('communication.settings.testWhatsappSuccess'),
        description: data.recipientMasked
          ? t('communication.settings.testWhatsappSentTo', { phone: data.recipientMasked })
          : undefined,
        variant: 'success',
      });
    } catch {
      setToast({
        open: true,
        title: t('communication.settings.testWhatsappFailed'),
        description: t('common.error'),
        variant: 'error',
      });
    } finally {
      setSendingTestWhatsapp(false);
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
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          {t('communication.settings.title')}
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {t('communication.settings.subtitle')}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title={t('communication.settings.remindersTitle')}>
          {settings && (
            <div className="space-y-6">
              <label className="flex cursor-pointer items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    {t('communication.settings.enableReminders')}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('communication.settings.enableRemindersDesc')}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.reminder_enabled}
                  onChange={(e) => setSettings({ ...settings, reminder_enabled: e.target.checked })}
                  className="h-5 w-5 accent-[#0E7A8B]"
                />
              </label>

              <div>
                <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-slate-900 dark:text-white">
                  <Bell className="h-4 w-4 text-[#0E7A8B] dark:text-[#3FA7B6]" />
                  {t('communication.settings.leadTimes')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {LEAD_TIME_OPTIONS.map((opt) => {
                    const selected = settings.reminder_lead_times.includes(opt.value);
                    return (
                      <button
                        type="button"
                        key={opt.value}
                        onClick={() => toggleLeadTime(opt.value)}
                        className={`rounded-xl border px-3 py-1.5 text-sm transition-colors ${
                          selected
                            ? 'border-[#0E7A8B] bg-[#0E7A8B]/10 text-[#0E7A8B] dark:text-[#3FA7B6]'
                            : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-2 text-sm font-medium text-slate-900 dark:text-white">
                  {t('communication.settings.channels')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {['email', 'sms', 'whatsapp'].map((ch) => {
                    const selected = settings.reminder_channels.includes(ch);
                    return (
                      <button
                        type="button"
                        key={ch}
                        onClick={() => toggleChannel(ch)}
                        className={`rounded-xl border px-3 py-1.5 text-sm transition-colors ${
                          selected
                            ? 'border-[#0E7A8B] bg-[#0E7A8B]/10 text-[#0E7A8B] dark:text-[#3FA7B6]'
                            : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                        }`}
                      >
                        {t(`communication.channel.${ch}`)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                {[
                  { key: 'send_confirmation', label: t('communication.settings.sendConfirmation') },
                  { key: 'send_cancellation', label: t('communication.settings.sendCancellation') },
                  { key: 'send_reschedule', label: t('communication.settings.sendReschedule') },
                  { key: 'send_status_sms', label: t('communication.settings.sendStatusSms') },
                  { key: 'send_status_whatsapp', label: t('communication.settings.sendStatusWhatsapp') },
                ].map((item) => (
                  <label key={item.key} className="flex cursor-pointer items-center justify-between gap-3">
                    <span className="text-sm text-slate-700 dark:text-slate-300">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(settings[item.key as keyof Settings])}
                      onChange={(e) => setSettings({ ...settings, [item.key]: e.target.checked })}
                      className="h-4 w-4 accent-[#0E7A8B]"
                    />
                  </label>
                ))}
              </div>

              <Button type="button" onClick={saveSettings} loading={saving}>
                {t('common.save')}
              </Button>
            </div>
          )}
        </Card>

        <div className="space-y-6">
          <Card title={t('communication.settings.smsTitle')}>
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <MessageSquare className="h-5 w-5 text-[#0E7A8B] dark:text-[#3FA7B6]" />
                <Badge variant={smsStatus?.twilioConfigured ? 'success' : 'default'}>
                  {smsStatus?.twilioConfigured
                    ? t('communication.settings.smsConfigured')
                    : t('communication.settings.smsNotConfigured')}
                </Badge>
              </div>

              <p className="text-sm text-slate-600 dark:text-slate-300">
                {t('communication.settings.smsTestDesc')}
              </p>

              <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs dark:bg-slate-800/50 sm:grid-cols-2">
                <div>
                  <p className="font-medium text-slate-500 dark:text-slate-400">
                    {t('communication.settings.smsFromNumber')}
                  </p>
                  <p className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100" dir="ltr">
                    {smsStatus?.fromNumberMasked ?? t('communication.settings.smsNotSet')}
                  </p>
                </div>
                <div>
                  <p className="font-medium text-slate-500 dark:text-slate-400">
                    {smsStatus?.recipientSource === 'clinic'
                      ? t('communication.settings.smsRecipientClinic')
                      : t('communication.settings.smsRecipientOwner')}
                  </p>
                  <p className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100" dir="ltr">
                    {smsStatus?.recipientPhoneMasked ?? t('communication.settings.smsNotSet')}
                  </p>
                </div>
              </div>

              {smsStatus && !smsStatus.twilioConfigured && (
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  {t('communication.settings.smsMissingEnvHint')}
                </p>
              )}

              {smsStatus && smsStatus.twilioConfigured && !smsStatus.recipientConfigured && (
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  {t('communication.settings.smsMissingPhoneHint')}
                </p>
              )}

              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={sendTestSms}
                  loading={sendingTestSms}
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {sendingTestSms
                    ? t('communication.settings.sendingTestSms')
                    : t('communication.settings.testSms')}
                </Button>
              </div>
            </div>
          </Card>

          <Card title={t('communication.settings.whatsappTitle')}>
            {whatsapp && (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <MessageCircle className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  <Badge variant={whatsapp.is_active ? 'success' : 'default'}>
                    {whatsapp.is_active ? t('common.active') : t('common.inactive')}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => setWhatsapp({ ...whatsapp, is_active: !whatsapp.is_active })}
                    className="ms-auto text-xs font-medium text-[#0E7A8B] hover:underline dark:text-[#3FA7B6]"
                  >
                    {whatsapp.is_active
                      ? t('communication.settings.deactivate')
                      : t('communication.settings.activate')}
                  </button>
                </div>

                <div className="space-y-3">
                  <label className="block">
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {t('communication.settings.whatsappAccountNumber')}
                    </span>
                    <input
                      type="tel"
                      dir="ltr"
                      value={whatsapp.whatsapp_number ?? ''}
                      onChange={(e) =>
                        setWhatsapp({ ...whatsapp, whatsapp_number: e.target.value || null })
                      }
                      placeholder={t('communication.settings.whatsappAccountNumberPlaceholder')}
                      className="form-input mt-1 h-10 w-full text-sm"
                    />
                    <span className="mt-1 block text-xs text-slate-400">
                      {t('communication.settings.whatsappAccountNumberDesc')}
                    </span>
                  </label>

                  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                    <span className="text-sm text-slate-700 dark:text-slate-300">
                      {t('communication.settings.autoNotifyWhatsapp')}
                    </span>
                    <input
                      type="checkbox"
                      checked={whatsapp.auto_notify_whatsapp}
                      onChange={(e) =>
                        setWhatsapp({ ...whatsapp, auto_notify_whatsapp: e.target.checked })
                      }
                      className="h-4 w-4 shrink-0 accent-[#0E7A8B]"
                    />
                  </label>

                  <label className="block">
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {t('communication.settings.phoneNumberId')}
                    </span>
                    <input
                      dir="ltr"
                      value={whatsapp.phone_number_id ?? ''}
                      onChange={(e) =>
                        setWhatsapp({ ...whatsapp, phone_number_id: e.target.value || null })
                      }
                      placeholder="123456789012345"
                      className="form-input mt-1 h-10 w-full text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {t('communication.settings.businessAccountId')}
                    </span>
                    <input
                      dir="ltr"
                      value={whatsapp.business_account_id ?? ''}
                      onChange={(e) =>
                        setWhatsapp({ ...whatsapp, business_account_id: e.target.value || null })
                      }
                      placeholder="WA Business Account ID"
                      className="form-input mt-1 h-10 w-full text-sm"
                    />
                  </label>
                  <label className="block">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {t('communication.settings.whatsappToken')}
                      </span>
                      {whatsapp.has_api_key && (
                        <Badge variant="success">
                          {t('communication.settings.whatsappTokenSavedBadge')}
                        </Badge>
                      )}
                    </div>
                    <input
                      type="password"
                      dir="ltr"
                      autoComplete="new-password"
                      value={whatsappTokenInput}
                      onChange={(e) => setWhatsappTokenInput(e.target.value)}
                      placeholder={
                        whatsapp.has_api_key
                          ? t('communication.settings.whatsappTokenReplacePlaceholder')
                          : '••••••••'
                      }
                      className="form-input mt-1 h-10 w-full text-sm"
                    />
                    <span className="mt-1 block text-xs text-slate-400">
                      {t('communication.settings.whatsappTokenDesc')}
                    </span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Button type="button" variant="secondary" onClick={saveWhatsapp} loading={saving}>
                    {t('common.save')}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={sendTestWhatsapp}
                    loading={sendingTestWhatsapp}
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    {sendingTestWhatsapp
                      ? t('communication.settings.sendingTestWhatsapp')
                      : t('communication.settings.testWhatsapp')}
                  </Button>
                </div>

                <div className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
                  <p className="font-medium text-slate-900 dark:text-white">
                    {t('communication.settings.webhookUrl')}
                  </p>
                  <code className="mt-1 block break-all rounded bg-white p-2 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
                    {origin ? `${origin}/api/communication/webhooks/whatsapp` : '/api/communication/webhooks/whatsapp'}
                  </code>
                  <p className="mt-2">{t('communication.settings.webhookDesc')}</p>
                </div>
              </div>
            )}
          </Card>
        </div>
      </div>

      <Toast
        open={toast.open}
        title={toast.title}
        description={toast.description}
        variant={toast.variant}
        onOpenChange={() => setToast({ open: false, title: '' })}
      />
    </div>
  );
}
