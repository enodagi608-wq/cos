'use client';

import { useTranslations } from 'next-intl';
import { TemplateForm } from '@/components/communication/TemplateForm';

export default function NewTemplatePage() {
  const t = useTranslations();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">{t('communication.templates.newTitle')}</h1>
        <p className="mt-1 text-sm text-[#64748B]">{t('communication.templates.newDesc')}</p>
      </div>
      <TemplateForm mode="create" />
    </div>
  );
}
