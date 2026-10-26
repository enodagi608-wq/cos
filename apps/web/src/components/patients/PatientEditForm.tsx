'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

import { Toast } from '@/components/ui/Toast';
import { Plus, Stethoscope, ArrowLeft } from 'lucide-react';

interface PatientEditFormProps {
  patient: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    national_id: string | null;
    birth_date: string | null;
    gender: string | null;
    language: string | null;
    preferred_communication: string | null;
    address: string | null;
    city: string | null;
    country: string | null;
    notes: string | null;
    emergency_contact_name: string | null;
    emergency_contact_phone: string | null;
    emergency_contact_relation: string | null;
    consent_for_treatment: boolean;
    consent_for_data_processing: boolean;
    privacy_opt_out_marketing: boolean;
    status: string;
    tags: string[];
  };
}

export default function PatientEditForm({ patient }: PatientEditFormProps) {
  const t = useTranslations();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const [form, setForm] = useState({
    name: patient.name,
    email: patient.email ?? '',
    phone: patient.phone ?? '',
    national_id: patient.national_id ?? '',
    birth_date: patient.birth_date ?? '',
    gender: patient.gender ?? 'unspecified',
    language: patient.language ?? 'ar',
    preferred_communication: patient.preferred_communication ?? 'phone',
    address: patient.address ?? '',
    city: patient.city ?? '',
    country: patient.country ?? '',
    notes: patient.notes ?? '',
    emergency_contact_name: patient.emergency_contact_name ?? '',
    emergency_contact_phone: patient.emergency_contact_phone ?? '',
    emergency_contact_relation: patient.emergency_contact_relation ?? '',
    consent_for_treatment: patient.consent_for_treatment,
    consent_for_data_processing: patient.consent_for_data_processing,
    status: patient.status,
  });

  useEffect(() => {
    setForm({
      name: patient.name,
      email: patient.email ?? '',
      phone: patient.phone ?? '',
      national_id: patient.national_id ?? '',
      birth_date: patient.birth_date ?? '',
      gender: patient.gender ?? 'unspecified',
      language: patient.language ?? 'ar',
      preferred_communication: patient.preferred_communication ?? 'phone',
      address: patient.address ?? '',
      city: patient.city ?? '',
      country: patient.country ?? '',
      notes: patient.notes ?? '',
      emergency_contact_name: patient.emergency_contact_name ?? '',
      emergency_contact_phone: patient.emergency_contact_phone ?? '',
      emergency_contact_relation: patient.emergency_contact_relation ?? '',
      consent_for_treatment: patient.consent_for_treatment,
      consent_for_data_processing: patient.consent_for_data_processing,
      status: patient.status,
    });
  }, [patient]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch(`/api/patients/${patient.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast({ open: true, title: json.message ?? t('common.error'), variant: 'error' });
        setLoading(false);
        return;
      }
      setToast({ open: true, title: t('patients.updated'), variant: 'success' });
      router.push(`/patients/${patient.id}`);
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
      setLoading(false);
    }
  };

  const GENDER_OPTIONS = ['male', 'female', 'other', 'unspecified'] as const;
  const LANGUAGE_OPTIONS = ['ar', 'en'] as const;
  const COMM_OPTIONS = ['phone', 'email', 'sms', 'whatsapp'] as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('patients.editPatient')}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('patients.editPatientDescription')}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => router.push(`/patients/${patient.id}`)}>
            <ArrowLeft className="mr-2 h-4 w-4" /> {t('common.back')}
          </Button>
        </div>
      </div>

      <Card className="p-6">
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('patients.name')} <span className="text-red-500">*</span></label>
              <Input id="name" required value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('patients.email')}</label>
              <Input id="email" type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('patients.phone')}</label>
              <Input id="phone" type="tel" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('patients.nationalId')}</label>
              <Input id="national_id" value={form.national_id} onChange={e => setForm(f => ({ ...f, national_id: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('patients.birthDate')}</label>
              <Input id="birth_date" type="date" value={form.birth_date} onChange={e => setForm(f => ({ ...f, birth_date: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('patients.gender')}</label>
              <div className="flex gap-2">
                {GENDER_OPTIONS.map(g => (
                  <label key={g} className="flex items-center gap-1.5 cursor-pointer text-sm">
                    <input
                      type="radio"
                      name="gender"
                      value={g}
                      checked={form.gender === g}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, gender: e.target.value as typeof form.gender }))}
                      className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500 dark:border-slate-600 dark:focus:ring-primary-500"
                    />
                    {g.charAt(0).toUpperCase() + g.slice(1)}
                  </label>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('patients.language')}</label>
              <div className="flex gap-2">
                {LANGUAGE_OPTIONS.map(l => (
                  <label key={l} className="flex items-center gap-1.5 cursor-pointer text-sm">
                    <input
                      type="radio"
                      name="language"
                      value={l}
                      checked={form.language === l}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, language: e.target.value as typeof form.language }))}
                      className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500 dark:border-slate-600 dark:focus:ring-primary-500"
                    />
                    {l === 'ar' ? t('patients.arabic') : t('patients.english')}
                  </label>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('patients.preferredCommunication')}</label>
              <div className="flex gap-2">
                {COMM_OPTIONS.map(c => (
                  <label key={c} className="flex items-center gap-1.5 cursor-pointer text-sm">
                    <input
                      type="radio"
                      name="preferred_communication"
                      value={c}
                      checked={form.preferred_communication === c}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, preferred_communication: e.target.value as typeof form.preferred_communication }))}
                      className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500 dark:border-slate-600 dark:focus:ring-primary-500"
                    />
                    {c.charAt(0).toUpperCase() + c.slice(1)}
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('patients.address')}</label>
              <Input id="address" value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('patients.city')}</label>
              <Input id="city" value={form.city} onChange={e => setForm(f => ({ ...f, city: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('patients.country')}</label>
              <Input id="country" value={form.country} onChange={e => setForm(f => ({ ...f, country: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('patients.notes')}</label>
              <textarea id="notes" rows={3} className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('patients.emergencyContactName')}</label>
            <Input id="emergency_contact_name" value={form.emergency_contact_name} onChange={e => setForm(f => ({ ...f, emergency_contact_name: e.target.value }))} />
          </div>
          <div className="grid gap-2">
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('patients.emergencyContactPhone')}</label>
              <Input id="emergency_contact_phone" type="tel" value={form.emergency_contact_phone} onChange={e => setForm(f => ({ ...f, emergency_contact_phone: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('patients.emergencyContactRelation')}</label>
              <Input id="emergency_contact_relation" value={form.emergency_contact_relation} onChange={e => setForm(f => ({ ...f, emergency_contact_relation: e.target.value }))} />
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/50">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">{t('patients.consent')}</h3>
            <div className="mt-2 space-y-2">
              <label className="flex items-start gap-3 text-sm text-slate-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={form.consent_for_treatment}
                  onChange={e => setForm(f => ({ ...f, consent_for_treatment: e.target.checked }))}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500 dark:border-slate-600 dark:focus:ring-primary-500"
                />
                <span>{t('patients.consentTreatment')}</span>
              </label>
              <label className="flex items-start gap-3 text-sm text-slate-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={form.consent_for_data_processing}
                  onChange={e => setForm(f => ({ ...f, consent_for_data_processing: e.target.checked }))}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500 dark:border-slate-600 dark:focus:ring-primary-500"
                />
                <span>{t('patients.consentDataProcessing')}</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={() => router.push(`/patients/${patient.id}`)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={loading} className="shadow-sm">
              {loading ? <Stethoscope className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}{t('patients.saveChanges')}
            </Button>
          </div>
        </form>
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
