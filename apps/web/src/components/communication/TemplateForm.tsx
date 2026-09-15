'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Toast } from '@/components/ui/Toast';
import { extractVariables, renderTemplate } from '@cos/communication';
import { Wand2 } from 'lucide-react';

interface TemplateFormProps {
  mode: 'create' | 'edit';
  initial?: {
    id: string;
    code: string;
    channel: string;
    subject: string | null;
    body: string;
    variables: string[];
    is_active: boolean;
  } | null;
}

const CHANNELS = ['email', 'sms', 'whatsapp'] as const;

const SAMPLE_VARIABLES: Record<string, string> = {
  patient_name: 'Ahmed Ali',
  clinic_name: 'Al Noor Clinic',
  appointment_date: '2026-08-10',
  appointment_time: '10:30',
  doctor_name: 'Dr. Sara',
  service_name: 'Consultation',
  clinic_phone: '+971 50 000 0000',
};

export function TemplateForm({ mode, initial }: TemplateFormProps) {
  const t = useTranslations();
  const router = useRouter();

  const [code, setCode] = useState(initial?.code ?? '');
  const [channel, setChannel] = useState<string>(initial?.channel ?? 'email');
  const [subject, setSubject] = useState(initial?.subject ?? '');
  const [body, setBody] = useState(initial?.body ?? '');
  const [isActive, setIsActive] = useState(initial?.is_active ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const detected = extractVariables(body);
  const preview = renderTemplate(body, SAMPLE_VARIABLES);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const payload = {
        code,
        channel,
        subject: subject || null,
        body,
        variables: detected,
        is_active: isActive,
      };
      const res = await fetch(initial ? `/api/communication/templates/${initial.id}` : '/api/communication/templates', {
        method: initial ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message ?? t('common.error'));
        return;
      }
      setToast({ open: true, title: t('communication.templates.saved'), variant: 'success' });
      setTimeout(() => router.push('/communication/templates'), 600);
    } catch {
      setError(t('common.error'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card title={initial ? t('communication.templates.editTitle') : t('communication.templates.newTitle')}>
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label={t('communication.templates.code')}
              value={code}
              onChange={(e) => setCode(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))}
              placeholder="appointment_confirmation"
              disabled={mode === 'edit'}
            />
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#0F172A]">{t('communication.templates.channel')}</label>
              <div className="flex gap-2">
                {CHANNELS.map((ch) => (
                  <Button
                    key={ch}
                    size="sm"
                    type="button"
                    variant={channel === ch ? 'primary' : 'secondary'}
                    onClick={() => setChannel(ch)}
                  >
                    {t(`communication.channel.${ch}`)}
                  </Button>
                ))}
              </div>
            </div>
          </div>

          <Input
            label={t('communication.templates.subject')}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={channel === 'email' ? 'Appointment Confirmation — {{clinic_name}}' : t('communication.templates.subjectOptional')}
          />

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="template-body" className="text-sm font-medium text-[#0F172A]">
                {t('communication.templates.body')}
              </label>
              <span className="flex items-center gap-1 text-xs text-[#94A3B8]">
                <Wand2 className="h-3 w-3" />
                {t('communication.templates.variablesHint')}
              </span>
            </div>
            <textarea
              id="template-body"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={10}
              placeholder={'Dear {{patient_name}},\n\nYour appointment at {{clinic_name}} is confirmed...'}
              className="w-full rounded-xl border border-[#E2E8F0] bg-white p-3 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          <div className="flex items-center justify-between">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-[#0F172A]">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-[#E2E8F0] accent-[#2563EB]"
              />
              {t('communication.templates.active')}
            </label>
            <Button onClick={handleSave} loading={saving}>
              {t('common.save')}
            </Button>
          </div>

          {error && <p className="text-sm text-[#EF4444]">{error}</p>}
        </div>
      </Card>

      <Card title={t('communication.templates.preview')}>
        <div className="space-y-4">
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-[#94A3B8]">
              {t('communication.templates.detectedVariables')}
            </p>
            {detected.length === 0 ? (
              <p className="mt-2 text-sm text-[#94A3B8]">{t('communication.templates.noVariables')}</p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {detected.map((v) => (
                  <span key={v} className="rounded-lg bg-white px-2 py-1 font-mono text-xs text-[#2563EB] ring-1 ring-[#E2E8F0]">
                    {'{{'}{v}{'}}'}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#E2E8F0] p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-[#94A3B8]">{t('communication.templates.previewLabel')}</p>
            <p className="mt-2 text-sm text-[#0F172A]">{subject ? `Subject: ${subject}` : null}</p>
            <div className="mt-2 whitespace-pre-wrap text-sm text-[#334155]">{preview}</div>
          </div>
        </div>
      </Card>

      <Toast open={toast.open} title={toast.title} variant={toast.variant} onOpenChange={() => setToast({ open: false, title: '' })} />
    </div>
  );
}
