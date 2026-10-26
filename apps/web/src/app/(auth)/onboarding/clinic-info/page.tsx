'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';

export default function ClinicInfoPage() {
  const t = useTranslations();
  const router = useRouter();

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError(t('common.fieldRequired'));
      return;
    }

    setLoading(true);

    const res = await fetch('/api/clinics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, address, phone }),
    });

    if (!res.ok) {
      setError(t('common.error'));
      setLoading(false);
      return;
    }

    router.push('/onboarding/working-hours');
  };

  return (
    <Card className="border border-slate-200 shadow-md shadow-slate-200/50 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none" title={t('onboarding.clinicInfo.title')} description={t('onboarding.clinicInfo.description')}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label={t('onboarding.clinicInfo.name')}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('onboarding.clinicInfo.namePlaceholder')}
          required
        />

        <Input
          label={t('onboarding.clinicInfo.address')}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder={t('onboarding.clinicInfo.addressPlaceholder')}
        />

        <Input
          label={t('onboarding.clinicInfo.phone')}
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder={t('onboarding.clinicInfo.phonePlaceholder')}
        />

        {error && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}

        <div className="flex justify-end gap-3">
          <Button type="submit" loading={loading}>
            {t('common.next')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
