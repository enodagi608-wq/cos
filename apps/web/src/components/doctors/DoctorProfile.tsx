'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Toast } from '@/components/ui/Toast';
import { Stethoscope, Phone, Mail, ShieldCheck } from 'lucide-react';

interface DoctorProfileProps {
  doctor: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    license_number: string | null;
    specialty: { name: string } | null;
    color: string;
    status: string;
    max_daily_appointments: number;
    online_booking_enabled: boolean;
    biography: string | null;
    before_buffer_minutes: number;
    after_buffer_minutes: number;
    booking_visibility: string;
    created_at: string;
    updated_at: string | null;
  };
}

export default function DoctorProfile({ doctor }: DoctorProfileProps) {
  const t = useTranslations();
  const router = useRouter();
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const handleEdit = () => {
    router.push(`/doctors/${doctor.id}/edit`);
  };

  const STATUS_VARIANTS: Record<string, 'default' | 'success' | 'warning' | 'danger'> = {
    active: 'success',
    inactive: 'warning',
    archived: 'danger',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl text-sm font-bold text-white shadow-sm" style={{ backgroundColor: doctor.color || '#2563EB' }}>
              {doctor.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{doctor.name}</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">{doctor.specialty?.name ?? t('doctors.generalPractitioner')}</p>
            </div>
          </div>
          <Badge variant={STATUS_VARIANTS[doctor.status] ?? 'default'}>
            {doctor.status.charAt(0).toUpperCase() + doctor.status.slice(1)}
          </Badge>
        </div>
        <div className="flex gap-2">
          <Button onClick={handleEdit}>
            <Stethoscope className="mr-2 h-4 w-4" /> {t('common.edit')}
          </Button>
          <Button variant="outline" onClick={() => router.push('/doctors')}>
            {t('common.back')}
          </Button>
        </div>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <Phone className="h-10 w-10 rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">{t('doctors.phone')}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{doctor.phone ?? t('patients.notAvailable')}</p>
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <Mail className="h-10 w-10 rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">{t('doctors.email')}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{doctor.email ?? t('patients.notAvailable')}</p>
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-10 w-10 rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">{t('doctors.maxDailyAppointments')}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{doctor.max_daily_appointments} {t('doctors.patientsPerDay')}</p>
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-10 w-10 rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">{t('doctors.beforeBuffer')}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{doctor.before_buffer_minutes} min</p>
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-10 w-10 rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">{t('doctors.afterBuffer')}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{doctor.after_buffer_minutes} min</p>
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-10 w-10 rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">{t('doctors.onlineBookingEnabled')}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{doctor.online_booking_enabled ? t('patients.yes') : t('patients.no')}</p>
            </div>
          </div>
        </Card>
      </div>

      {doctor.biography && (
        <Card className="p-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">{t('doctors.biography')}</h3>
          <p className="text-sm text-slate-600 dark:text-slate-400">{doctor.biography}</p>
        </Card>
      )}

      <Card className="p-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">{t('doctors.settings')}</h3>
        <div className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
          <div className="flex justify-between">
            <span>{t('doctors.bookingVisibility')}</span>
            <span>{doctor.booking_visibility.charAt(0).toUpperCase() + doctor.booking_visibility.slice(1)}</span>
          </div>
          <div className="flex justify-between">
            <span>{t('patients.createdAt')}</span>
            <span>{new Date(doctor.created_at).toLocaleDateString()}</span>
          </div>
          {doctor.updated_at && (
            <div className="flex justify-between">
              <span>{t('patients.updatedAt')}</span>
              <span>{new Date(doctor.updated_at).toLocaleDateString()}</span>
            </div>
          )}
        </div>
      </Card>

      <Toast
        open={toast.open}
        onOpenChange={(open) => setToast({ ...toast, open })}
        title={toast.title}
        variant={toast.variant}
      />
    </div>
  );
}
