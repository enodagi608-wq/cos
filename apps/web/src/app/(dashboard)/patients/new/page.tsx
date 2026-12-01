'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { usePermissions } from '@/lib/permissions/usePermissions';
import { LEBANON_AREAS, LEBANON_COUNTRY_NAME } from '@/lib/lebanon/areas';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Toast } from '@/components/ui/Toast';
import { ArrowLeft, Plus, Loader2, Users } from 'lucide-react';

export default function NewPatientPage() {
  const t = useTranslations();
  const locale = useLocale();
  const isAr = locale === 'ar';
  const router = useRouter();
  const { profile } = useAuth();
  const { can } = usePermissions();

  const canCreate = can.manage('patient') || can.create('patient');
  const isReceptionist = profile?.role === 'receptionist';

  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({
    open: false,
    title: '',
  });

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    national_id: '',
    birth_date: '',
    gender: 'unspecified' as 'male' | 'female' | 'other' | 'unspecified',
    language: 'ar' as 'ar' | 'en',
    preferred_communication: 'phone' as 'phone' | 'email' | 'sms' | 'whatsapp',
    address: '',
    city: '',
    country: LEBANON_COUNTRY_NAME,
    notes: '',
    emergency_contact_name: '',
    emergency_contact_phone: '',
    emergency_contact_relation: '',
    consent_for_treatment: false,
    consent_for_data_processing: false,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;

    setSaving(true);
    try {
      const payload = isReceptionist
        ? {
            name: form.name.trim(),
            phone: form.phone.trim() || null,
            email: form.email.trim() || '',
          }
        : {
            ...form,
            name: form.name.trim(),
            email: form.email.trim(),
            phone: form.phone.trim(),
            national_id: form.national_id.trim(),
            birth_date: form.birth_date.trim(),
            address: form.address.trim(),
            city: form.city.trim(),
            country: form.country.trim() || LEBANON_COUNTRY_NAME,
            notes: form.notes.trim(),
            emergency_contact_name: form.emergency_contact_name.trim(),
            emergency_contact_phone: form.emergency_contact_phone.trim(),
            emergency_contact_relation: form.emergency_contact_relation.trim(),
            status: 'active',
          };

      const res = await fetch('/api/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!res.ok || !json.id) {
        setToast({ open: true, title: json.message ?? t('common.error'), variant: 'error' });
        setSaving(false);
        return;
      }

      setToast({ open: true, title: t('patients.created'), variant: 'success' });
      router.push(`/patients/${json.id}`);
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
      setSaving(false);
    }
  };

  if (!canCreate) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t('patients.addPatient')}
          </h1>
          <Button variant="outline" onClick={() => router.push('/patients')}>
            <ArrowLeft className="me-2 h-4 w-4 rtl:rotate-180" />
            {t('common.back')}
          </Button>
        </div>
        <Card className="py-10 text-center">
          <Users className="mx-auto mb-3 h-10 w-10 text-slate-400 dark:text-slate-500" />
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {isAr ? 'لا تملك صلاحية إضافة ملفات المرضى.' : 'You do not have permission to create patient records.'}
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t('patients.addPatient')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t('patients.addPatientDescription')}
          </p>
        </div>
        <Button variant="outline" onClick={() => router.push('/patients')}>
          <ArrowLeft className="me-2 h-4 w-4 rtl:rotate-180" />
          {t('common.back')}
        </Button>
      </div>

      <Card className="p-6">
        <form onSubmit={handleSubmit} className="space-y-6">
          {isReceptionist && (
            <div className="rounded-xl border border-[#0E7A8B]/20 bg-[#0E7A8B]/5 px-4 py-3 text-xs text-slate-700 dark:border-[#3FA7B6]/30 dark:bg-[#0E7A8B]/15 dark:text-slate-200">
              {t('patients.receptionLimitedHint')}
            </div>
          )}

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <Input
              id="new-patient-name"
              label={t('patients.name')}
              required
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              placeholder={isAr ? 'مثال: كريم حداد' : 'e.g. Karim Haddad'}
            />
            <Input
              id="new-patient-phone"
              label={t('patients.phone')}
              type="tel"
              value={form.phone}
              onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
              placeholder="+961 3 000 000"
            />
            <Input
              id="new-patient-email"
              label={t('patients.email')}
              type="email"
              value={form.email}
              onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
              placeholder="patient@example.com"
            />

            {!isReceptionist && (
              <>
                <Input
                  id="new-patient-national-id"
                  label={t('patients.nationalId')}
                  value={form.national_id}
                  onChange={(e) => setForm((prev) => ({ ...prev, national_id: e.target.value }))}
                />
                <Input
                  id="new-patient-birth-date"
                  label={t('patients.birthDate')}
                  type="date"
                  value={form.birth_date}
                  onChange={(e) => setForm((prev) => ({ ...prev, birth_date: e.target.value }))}
                />
                <div className="space-y-1.5">
                  <label htmlFor="new-patient-gender" className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                    {t('patients.gender')}
                  </label>
                  <select
                    id="new-patient-gender"
                    value={form.gender}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        gender: e.target.value as typeof prev.gender,
                      }))
                    }
                    className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#0E7A8B] focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="unspecified">{t('patients.unspecified')}</option>
                    <option value="male">{t('patients.male')}</option>
                    <option value="female">{t('patients.female')}</option>
                    <option value="other">{t('patients.other')}</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="new-patient-language" className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                    {t('patients.language')}
                  </label>
                  <select
                    id="new-patient-language"
                    value={form.language}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        language: e.target.value as 'ar' | 'en',
                      }))
                    }
                    className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#0E7A8B] focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="ar">{t('patients.arabic')}</option>
                    <option value="en">{t('patients.english')}</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="new-patient-comm" className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                    {t('patients.preferredCommunication')}
                  </label>
                  <select
                    id="new-patient-comm"
                    value={form.preferred_communication}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        preferred_communication: e.target.value as typeof prev.preferred_communication,
                      }))
                    }
                    className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#0E7A8B] focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="phone">{t('patients.phone')}</option>
                    <option value="sms">{t('communication.channel.sms')}</option>
                    <option value="whatsapp">{t('communication.channel.whatsapp')}</option>
                    <option value="email">{t('communication.channel.email')}</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="new-patient-city" className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                    {t('patients.city')}
                  </label>
                  <input
                    id="new-patient-city"
                    list="new-patient-lebanon-cities"
                    value={form.city}
                    onChange={(e) => setForm((prev) => ({ ...prev, city: e.target.value }))}
                    placeholder={t('profile.cityPlaceholder')}
                    className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E7A8B] focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-white"
                  />
                  <datalist id="new-patient-lebanon-cities">
                    {LEBANON_AREAS.map((area) => (
                      <option key={area.id} value={area.nameEn} />
                    ))}
                  </datalist>
                </div>
              </>
            )}
          </div>

          {!isReceptionist && (
            <>
              <div className="grid gap-5 sm:grid-cols-2">
                <Input
                  id="new-patient-country"
                  label={t('patients.country')}
                  value={form.country}
                  readOnly
                  disabled
                />
                <Input
                  id="new-patient-address"
                  label={t('patients.address')}
                  value={form.address}
                  onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="new-patient-notes" className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                  {t('patients.patientNotesTitle')}
                </label>
                <textarea
                  id="new-patient-notes"
                  rows={3}
                  value={form.notes}
                  onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder={t('patients.patientNotesPlaceholder')}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E7A8B] focus:outline-none focus:ring-2 focus:ring-[#0E7A8B]/20 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div className="grid gap-5 sm:grid-cols-3">
                <Input
                  id="new-patient-ec-name"
                  label={t('patients.emergencyContactName')}
                  value={form.emergency_contact_name}
                  onChange={(e) => setForm((prev) => ({ ...prev, emergency_contact_name: e.target.value }))}
                />
                <Input
                  id="new-patient-ec-phone"
                  label={t('patients.emergencyContactPhone')}
                  type="tel"
                  value={form.emergency_contact_phone}
                  onChange={(e) => setForm((prev) => ({ ...prev, emergency_contact_phone: e.target.value }))}
                />
                <Input
                  id="new-patient-ec-relation"
                  label={t('patients.emergencyContactRelation')}
                  value={form.emergency_contact_relation}
                  onChange={(e) => setForm((prev) => ({ ...prev, emergency_contact_relation: e.target.value }))}
                />
              </div>

              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/50">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t('patients.consent')}</h3>
                <label className="flex items-start gap-3 text-sm text-slate-600 dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={form.consent_for_treatment}
                    onChange={(e) => setForm((prev) => ({ ...prev, consent_for_treatment: e.target.checked }))}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0E7A8B] focus:ring-[#0E7A8B]"
                  />
                  <span>{t('patients.consentTreatment')}</span>
                </label>
                <label className="flex items-start gap-3 text-sm text-slate-600 dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={form.consent_for_data_processing}
                    onChange={(e) => setForm((prev) => ({ ...prev, consent_for_data_processing: e.target.checked }))}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0E7A8B] focus:ring-[#0E7A8B]"
                  />
                  <span>{t('patients.consentDataProcessing')}</span>
                </label>
              </div>
            </>
          )}

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => router.push('/patients')}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={saving || !form.name.trim()}>
              {saving ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Plus className="me-2 h-4 w-4" />}
              {t('patients.createPatient')}
            </Button>
          </div>
        </form>
      </Card>

      <Toast
        open={toast.open}
        onOpenChange={(open) => setToast((prev) => ({ ...prev, open }))}
        title={toast.title}
        variant={toast.variant}
      />
    </div>
  );
}
