'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { LEBANON_AREAS, LEBANON_GOVERNORATES } from '@/lib/lebanon/areas';
import { MapPin } from 'lucide-react';

export default function ClinicInfoPage() {
  const t = useTranslations();
  const locale = useLocale();
  const isAr = locale === 'ar';
  const router = useRouter();

  const [name, setName] = useState('');
  const [governorate, setGovernorate] = useState('beirut');
  const [area, setArea] = useState('Hamra');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const areaOptions = LEBANON_AREAS.filter((a) => !governorate || a.governorateId === governorate);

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
      body: JSON.stringify({
        name,
        country: 'Lebanon',
        governorate,
        area,
        city: area,
        address,
        phone,
      }),
    });

    if (!res.ok) {
      setError(t('common.error'));
      setLoading(false);
      return;
    }

    router.push('/onboarding/working-hours');
  };

  return (
    <Card
      className="border border-slate-200 shadow-md shadow-slate-200/50 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none"
      title={t('onboarding.clinicInfo.title')}
      description={t('onboarding.clinicInfo.description')}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center gap-2 rounded-xl border border-[#0E7A8B]/25 bg-[#0E7A8B]/5 px-3 py-2 text-xs font-medium text-[#0E7A8B] dark:border-[#3FA7B6]/30 dark:bg-[#0E7A8B]/15 dark:text-[#3FA7B6]">
          <MapPin className="h-3.5 w-3.5 shrink-0" />
          <span>{t('onboarding.clinicInfo.lebanonNotice')}</span>
        </div>

        <Input
          label={t('onboarding.clinicInfo.name')}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('onboarding.clinicInfo.namePlaceholder')}
          required
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {t('onboarding.clinicInfo.governorate')}
            </label>
            <select
              value={governorate}
              onChange={(e) => {
                const nextGov = e.target.value;
                setGovernorate(nextGov);
                const firstArea = LEBANON_AREAS.find((a) => a.governorateId === nextGov);
                if (firstArea) setArea(firstArea.nameEn);
              }}
              className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {LEBANON_GOVERNORATES.map((g) => (
                <option key={g.id} value={g.id}>
                  {isAr ? g.nameAr : g.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {t('onboarding.clinicInfo.area')}
            </label>
            <select
              value={area}
              onChange={(e) => setArea(e.target.value)}
              className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {areaOptions.map((a) => (
                <option key={a.id} value={a.nameEn}>
                  {isAr ? a.nameAr : a.nameEn}
                </option>
              ))}
            </select>
          </div>
        </div>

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
          placeholder="+961 1 234 567"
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
