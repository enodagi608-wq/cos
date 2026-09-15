'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import { TemplateForm } from '@/components/communication/TemplateForm';
import { Toast } from '@/components/ui/Toast';

export default function EditTemplatePage() {
  const t = useTranslations();
  const { templateId } = useParams<{ templateId: string }>();
  const [initial, setInitial] = useState<React.ComponentProps<typeof TemplateForm>['initial']>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'error' }>({ open: false, title: '' });

  useEffect(() => {
    if (!templateId) return;
    fetch(`/api/communication/templates/${templateId}`)
      .then((r) => r.json())
      .then((data) => {
        if (data?.id) setInitial(data);
        else setToast({ open: true, title: t('communication.templates.notFound'), variant: 'error' });
      })
      .catch(() => setToast({ open: true, title: t('common.error'), variant: 'error' }))
      .finally(() => setLoading(false));
  }, [templateId, t]);

  if (loading) {
    return (
      <div className="animate-pulse space-y-4">
        <div className="h-8 w-1/3 rounded bg-[#E2E8F0]" />
        <div className="h-64 rounded-2xl bg-[#E2E8F0]" />
      </div>
    );
  }

  if (!initial) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">{t('communication.templates.notFound')}</h1>
        <Toast open={toast.open} title={toast.title} variant={toast.variant} onOpenChange={() => setToast({ open: false, title: '' })} />
      </div>
    );
  }

  return <TemplateForm mode="edit" initial={initial} />;
}
