'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';

interface StaffEntry {
  name: string;
  email: string;
  role: 'receptionist' | 'doctor';
}

export default function InviteStaffPage() {
  const t = useTranslations();
  const router = useRouter();

  const [staff, setStaff] = useState<StaffEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [newStaff, setNewStaff] = useState<StaffEntry>({
    name: '',
    email: '',
    role: 'receptionist',
  });

  const addStaff = () => {
    if (!newStaff.name.trim() || !newStaff.email.trim()) return;
    setStaff((prev) => [...prev, { ...newStaff }]);
    setNewStaff({ name: '', email: '', role: 'receptionist' });
  };

  const removeStaff = (index: number) => {
    setStaff((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (staff.length > 0) {
        const res = await fetch('/api/invitations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ invitations: staff }),
        });
        if (!res.ok) {
          const json = (await res.json().catch(() => ({}))) as { message?: string };
          setError(json.message || t('common.error'));
          return;
        }
      }
      router.push('/onboarding/ready');
    } catch {
      setError(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card
      className="border border-slate-200 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:shadow-none"
      title={t('onboarding.inviteStaff.title')}
      description={t('onboarding.inviteStaff.description')}
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              label={t('onboarding.inviteStaff.name')}
              value={newStaff.name}
              onChange={(e) => setNewStaff((prev) => ({ ...prev, name: e.target.value }))}
              placeholder={t('onboarding.inviteStaff.namePlaceholder')}
            />
            <Input
              label={t('auth.email')}
              type="email"
              value={newStaff.email}
              onChange={(e) => setNewStaff((prev) => ({ ...prev, email: e.target.value }))}
              placeholder="staff@clinic.com"
            />
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {t('onboarding.inviteStaff.role')}
              </label>
              <select
                value={newStaff.role}
                onChange={(e) =>
                  setNewStaff((prev) => ({ ...prev, role: e.target.value as 'receptionist' | 'doctor' }))
                }
                className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="receptionist">{t('roles.receptionist')}</option>
                <option value="doctor">{t('roles.doctor')}</option>
              </select>
            </div>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={addStaff}>
            {t('onboarding.inviteStaff.add')}
          </Button>
        </div>

        {staff.length > 0 && (
          <div className="space-y-2">
            {staff.map((person, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{person.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {person.email} — {t(`roles.${person.role}`)}
                  </p>
                </div>
                <Button type="button" variant="ghost" size="sm" onClick={() => removeStaff(i)}>
                  {t('common.remove')}
                </Button>
              </div>
            ))}
          </div>
        )}

        {error && (
          <p className="text-sm text-red-600 dark:text-red-400" role="alert">
            {error}
          </p>
        )}

        <div className="flex justify-between">
          <Button type="button" variant="ghost" onClick={() => router.push('/onboarding/add-services')}>
            {t('common.back')}
          </Button>
          <div className="flex gap-3">
            <Button
              type="button"
              variant="secondary"
              onClick={() => router.push('/onboarding/ready')}
            >
              {t('common.skip')}
            </Button>
            <Button type="submit" loading={loading}>
              {t('common.next')}
            </Button>
          </div>
        </div>
      </form>
    </Card>
  );
}
