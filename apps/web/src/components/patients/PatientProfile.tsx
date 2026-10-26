'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Toast } from '@/components/ui/Toast';
import { User, Phone, Mail, ShieldCheck, MapPin } from 'lucide-react';

interface PatientProfileProps {
  patient: {
    id: string;
    name: string;
    email?: string | null;
    phone?: string | null;
    national_id?: string | null;
    birth_date?: string | null;
    gender?: string | null;
    language?: string | null;
    preferred_communication?: string | null;
    address?: string | null;
    city?: string | null;
    country?: string | null;
    notes?: string | null;
    emergency_contact_name?: string | null;
    emergency_contact_phone?: string | null;
    emergency_contact_relation?: string | null;
    consent_for_treatment?: boolean;
    consent_for_data_processing?: boolean;
    privacy_opt_out_marketing?: boolean;
    status: string;
    created_at: string;
    updated_at?: string | null;
    tags?: string[];
  };
  limited?: boolean;
}

export default function PatientProfile({ patient, limited = false }: PatientProfileProps) {
  const t = useTranslations();
  const router = useRouter();
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const handleEdit = () => {
    router.push(`/patients/${patient.id}/edit`);
  };

  const GENDER_LABELS: Record<string, string> = {
    male: t('patients.male'),
    female: t('patients.female'),
    other: t('patients.other'),
    unspecified: t('patients.unspecified'),
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{patient.name}</h1>
          <Badge variant={patient.status === 'active' ? 'success' : 'default'}>
            {patient.status.charAt(0).toUpperCase() + patient.status.slice(1)}
          </Badge>
        </div>
        <div className="flex gap-2">
          {!limited && <Button onClick={handleEdit}>
            <User className="mr-2 h-4 w-4" /> {t('common.edit')}
          </Button>}
          <Button variant="outline" onClick={() => router.push('/patients')}>
            {t('common.back')}
          </Button>
        </div>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <User className="h-10 w-10 rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">{t('patients.name')}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{patient.name}</p>
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <Phone className="h-10 w-10 rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">{t('patients.phone')}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{patient.phone ?? t('patients.notAvailable')}</p>
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <Mail className="h-10 w-10 rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">{t('patients.email')}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{patient.email ?? t('patients.notAvailable')}</p>
            </div>
          </div>
        </Card>
        {!limited && <>
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-10 w-10 rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">{t('patients.birthDate')}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{patient.birth_date ?? t('patients.notAvailable')}</p>
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-10 w-10 rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">{t('patients.gender')}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{GENDER_LABELS[patient.gender ?? 'unspecified'] ?? t('patients.unspecified')}</p>
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-10 w-10 rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">{t('patients.language')}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{patient.language === 'ar' ? t('patients.arabic') : t('patients.english')}</p>
            </div>
          </div>
        </Card>
        </>}
      </div>

      {!limited && <div className="grid gap-6 sm:grid-cols-2">
        <Card className="p-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">{t('patients.emergencyContact')}</h3>
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
              <User className="h-4 w-4 shrink-0" />
              <span>{patient.emergency_contact_name ?? t('patients.notAvailable')}</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
              <Phone className="h-4 w-4 shrink-0" />
              <span>{patient.emergency_contact_phone ?? t('patients.notAvailable')}</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>{patient.emergency_contact_relation ?? t('patients.notAvailable')}</span>
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">{t('patients.consent')}</h3>
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
              <span className={`w-3 h-3 rounded-full ${patient.consent_for_treatment ? 'bg-green-500' : 'bg-slate-400'}`} />
              <span>{t('patients.consentTreatment')}: {patient.consent_for_treatment ? t('patients.yes') : t('patients.no')}</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
              <span className={`w-3 h-3 rounded-full ${patient.consent_for_data_processing ? 'bg-green-500' : 'bg-slate-400'}`} />
              <span>{t('patients.consentDataProcessing')}: {patient.consent_for_data_processing ? t('patients.yes') : t('patients.no')}</span>
            </div>
          </div>
        </Card>
      </div>}

      {!limited && (patient.address || patient.city || patient.country || patient.notes) && (
        <Card className="p-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">{t('patients.address')}</h3>
          <div className="space-y-2">
            {patient.address && (
              <div className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-400">
                <MapPin className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{patient.address}</span>
              </div>
            )}
            {patient.city || patient.country && (
              <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                <span>{[patient.city, patient.country].filter(Boolean).join(', ')}</span>
              </div>
            )}
            {patient.notes && (
              <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-sm text-slate-600 dark:text-slate-400 italic">
                {patient.notes}
              </div>
            )}
          </div>
        </Card>
      )}

      <Card className="p-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">{t('patients.metadata')}</h3>
        <div className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
          <div className="flex justify-between">
            <span>{t('patients.createdAt')}</span>
            <span>{new Date(patient.created_at).toLocaleDateString()}</span>
          </div>
          {!limited && patient.updated_at && (
            <div className="flex justify-between">
              <span>{t('patients.updatedAt')}</span>
              <span>{new Date(patient.updated_at).toLocaleDateString()}</span>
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
