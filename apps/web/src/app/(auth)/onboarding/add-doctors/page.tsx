'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';

interface DoctorEntry {
  name: string;
  specialty: string;
  email: string;
  phone: string;
}

export default function AddDoctorsPage() {
  const t = useTranslations();
  const router = useRouter();

  const [doctors, setDoctors] = useState<DoctorEntry[]>([
    { name: '', specialty: '', email: '', phone: '' },
  ]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const updateDoctor = (index: number, field: keyof DoctorEntry, value: string) => {
    setDoctors((prev) => prev.map((d, i) => (i === index ? { ...d, [field]: value } : d)));
  };

  const addDoctor = () => {
    setDoctors((prev) => [...prev, { name: '', specialty: '', email: '', phone: '' }]);
  };

  const removeDoctor = (index: number) => {
    setDoctors((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const validDoctors = doctors.filter((d) => d.name.trim());
      if (validDoctors.length > 0) {
        const res = await fetch('/api/doctors/bulk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ doctors: validDoctors }),
        });
        if (!res.ok) {
          const json = (await res.json().catch(() => ({}))) as { message?: string };
          setError(json.message || t('common.error'));
          return;
        }
      }
      router.push('/onboarding/add-services');
    } catch {
      setError(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card
      className="border border-slate-200 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:shadow-none"
      title={t('onboarding.addDoctors.title')}
      description={t('onboarding.addDoctors.description')}
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {doctors.map((doctor, index) => (
          <div
            key={index}
            className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-900 dark:text-white">
                {t('onboarding.addDoctors.doctorNumber', { number: index + 1 })}
              </span>
              {doctors.length > 1 && (
                <Button type="button" variant="ghost" size="sm" onClick={() => removeDoctor(index)}>
                  {t('common.remove')}
                </Button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label={t('onboarding.addDoctors.name')}
                value={doctor.name}
                onChange={(e) => updateDoctor(index, 'name', e.target.value)}
                placeholder={t('onboarding.addDoctors.namePlaceholder')}
                required
              />
              <Input
                label={t('onboarding.addDoctors.specialty')}
                value={doctor.specialty}
                onChange={(e) => updateDoctor(index, 'specialty', e.target.value)}
                placeholder={t('onboarding.addDoctors.specialtyPlaceholder')}
              />
              <Input
                label={t('auth.email')}
                type="email"
                value={doctor.email}
                onChange={(e) => updateDoctor(index, 'email', e.target.value)}
                placeholder="doctor@clinic.com"
              />
              <Input
                label={t('onboarding.addDoctors.phone')}
                type="tel"
                value={doctor.phone}
                onChange={(e) => updateDoctor(index, 'phone', e.target.value)}
                placeholder={t('onboarding.addDoctors.phonePlaceholder')}
              />
            </div>
          </div>
        ))}

        <Button type="button" variant="secondary" className="w-full" onClick={addDoctor}>
          {t('onboarding.addDoctors.addAnother')}
        </Button>

        {error && (
          <p className="text-sm text-red-600 dark:text-red-400" role="alert">
            {error}
          </p>
        )}

        <div className="flex justify-between">
          <Button type="button" variant="ghost" onClick={() => router.push('/onboarding/working-hours')}>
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
