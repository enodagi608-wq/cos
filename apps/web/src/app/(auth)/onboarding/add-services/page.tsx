'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';

interface ServiceEntry {
  name: string;
  duration: string;
  price: string;
  category: string;
}

export default function AddServicesPage() {
  const t = useTranslations();
  const router = useRouter();

  const [services, setServices] = useState<ServiceEntry[]>([
    { name: '', duration: '30', price: '', category: '' },
  ]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const updateService = (index: number, field: keyof ServiceEntry, value: string) => {
    setServices((prev) => prev.map((s, i) => (i === index ? { ...s, [field]: value } : s)));
  };

  const addService = () => {
    setServices((prev) => [...prev, { name: '', duration: '30', price: '', category: '' }]);
  };

  const removeService = (index: number) => {
    setServices((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const validServices = services.filter((s) => s.name.trim());
      if (validServices.length > 0) {
        const res = await fetch('/api/services/bulk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ services: validServices }),
        });
        if (!res.ok) {
          const json = (await res.json().catch(() => ({}))) as { message?: string };
          setError(json.message || t('common.error'));
          return;
        }
      }
      router.push('/onboarding/invite-staff');
    } catch {
      setError(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card
      className="border border-slate-200 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:shadow-none"
      title={t('onboarding.addServices.title')}
      description={t('onboarding.addServices.description')}
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {services.map((service, index) => (
          <div
            key={index}
            className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-900 dark:text-white">
                {t('onboarding.addServices.serviceNumber', { number: index + 1 })}
              </span>
              {services.length > 1 && (
                <Button type="button" variant="ghost" size="sm" onClick={() => removeService(index)}>
                  {t('common.remove')}
                </Button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label={t('onboarding.addServices.name')}
                value={service.name}
                onChange={(e) => updateService(index, 'name', e.target.value)}
                placeholder={t('onboarding.addServices.namePlaceholder')}
                required
              />
              <Input
                label={t('onboarding.addServices.category')}
                value={service.category}
                onChange={(e) => updateService(index, 'category', e.target.value)}
                placeholder={t('onboarding.addServices.categoryPlaceholder')}
              />
              <Input
                label={t('onboarding.addServices.duration')}
                type="number"
                value={service.duration}
                onChange={(e) => updateService(index, 'duration', e.target.value)}
                min="5"
                max="480"
              />
              <Input
                label={t('onboarding.addServices.price')}
                type="number"
                value={service.price}
                onChange={(e) => updateService(index, 'price', e.target.value)}
                min="0"
                placeholder="0.00"
              />
            </div>
          </div>
        ))}

        <Button type="button" variant="secondary" className="w-full" onClick={addService}>
          {t('onboarding.addServices.addAnother')}
        </Button>

        {error && (
          <p className="text-sm text-red-600 dark:text-red-400" role="alert">
            {error}
          </p>
        )}

        <div className="flex justify-between">
          <Button type="button" variant="ghost" onClick={() => router.push('/onboarding/add-doctors')}>
            {t('common.back')}
          </Button>
          <Button type="submit" loading={loading}>
            {t('common.next')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
