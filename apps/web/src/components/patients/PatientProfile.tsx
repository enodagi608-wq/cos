'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Toast } from '@/components/ui/Toast';
import { PatientAvatar } from '@/components/ui/PatientAvatar';
import {
  User,
  Phone,
  Mail,
  ShieldCheck,
  MapPin,
  FileText,
  Save,
  HeartPulse,
  ShieldAlert,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
} from 'lucide-react';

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
  userRole?: string;
  initialNotes?: string;
  initialNotesUpdatedAt?: string | null;
  initialMedicalHistory?: {
    chronic_conditions: string[];
    allergies: string[];
    updated_at: string | null;
  };
}

export default function PatientProfile({
  patient,
  limited = false,
  userRole,
  initialNotes = '',
  initialNotesUpdatedAt = null,
  initialMedicalHistory,
}: PatientProfileProps) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({
    open: false,
    title: '',
  });

  const canViewMedicalHistory = !limited || userRole === 'receptionist';
  const canEditMedicalHistory =
    userRole === 'doctor' || userRole === 'receptionist' || userRole === 'super_admin';
  const [activeTab, setActiveTab] = useState<'profile' | 'medical_history'>('profile');

  const [savedNote, setSavedNote] = useState(initialNotes);
  const [noteText, setNoteText] = useState(initialNotes);
  const [noteUpdatedAt, setNoteUpdatedAt] = useState<string | null>(initialNotesUpdatedAt);
  const [savingNote, setSavingNote] = useState(false);

  const [savedClinicalNote, setSavedClinicalNote] = useState(patient.notes ?? '');
  const [clinicalNoteText, setClinicalNoteText] = useState(patient.notes ?? '');
  const [savingClinicalNote, setSavingClinicalNote] = useState(false);

  const [savedConditions, setSavedConditions] = useState<string[]>(
    initialMedicalHistory?.chronic_conditions ?? [],
  );
  const [conditions, setConditions] = useState<string[]>(
    initialMedicalHistory?.chronic_conditions ?? [],
  );
  const [savedAllergies, setSavedAllergies] = useState<string[]>(
    initialMedicalHistory?.allergies ?? [],
  );
  const [allergies, setAllergies] = useState<string[]>(
    initialMedicalHistory?.allergies ?? [],
  );
  const [medicalUpdatedAt, setMedicalUpdatedAt] = useState<string | null>(
    initialMedicalHistory?.updated_at ?? null,
  );
  const [savingMedicalHistory, setSavingMedicalHistory] = useState(false);

  const [newCondition, setNewCondition] = useState('');
  const [newAllergy, setNewAllergy] = useState('');
  const [editingItem, setEditingItem] = useState<{
    section: 'conditions' | 'allergies';
    index: number;
    value: string;
  } | null>(null);

  const handleEdit = () => {
    router.push(`/patients/${patient.id}/edit`);
  };

  const handleSaveNotes = async () => {
    setSavingNote(true);
    try {
      const res = await fetch(`/api/patients/${patient.id}/notes`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: noteText }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        notes?: string;
        updated_at?: string | null;
        message?: string;
      };
      if (!res.ok) {
        setToast({ open: true, title: json.message ?? t('common.error'), variant: 'error' });
        return;
      }
      const nextValue = json.notes ?? noteText.trim();
      setSavedNote(nextValue);
      setNoteText(nextValue);
      if (json.updated_at !== undefined) setNoteUpdatedAt(json.updated_at);
      setToast({ open: true, title: t('patients.notesSaved'), variant: 'success' });
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setSavingNote(false);
    }
  };

  const handleSaveClinicalNotes = async () => {
    setSavingClinicalNote(true);
    try {
      const res = await fetch(`/api/patients/${patient.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: clinicalNoteText }),
      });
      const json = (await res.json().catch(() => ({}))) as { notes?: string | null; message?: string };
      if (!res.ok) {
        setToast({ open: true, title: json.message ?? t('common.error'), variant: 'error' });
        return;
      }
      const nextValue = json.notes ?? clinicalNoteText;
      setSavedClinicalNote(nextValue);
      setClinicalNoteText(nextValue);
      setToast({ open: true, title: t('patients.notesSaved'), variant: 'success' });
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setSavingClinicalNote(false);
    }
  };

  const addMedicalEntry = (section: 'conditions' | 'allergies') => {
    const raw = section === 'conditions' ? newCondition : newAllergy;
    const trimmed = raw.trim();
    if (!trimmed) return;

    const targetList = section === 'conditions' ? conditions : allergies;
    if (targetList.some((item) => item.toLowerCase() === trimmed.toLowerCase())) {
      if (section === 'conditions') setNewCondition('');
      else setNewAllergy('');
      return;
    }

    if (section === 'conditions') {
      setConditions([...conditions, trimmed]);
      setNewCondition('');
    } else {
      setAllergies([...allergies, trimmed]);
      setNewAllergy('');
    }
  };

  const removeMedicalEntry = (section: 'conditions' | 'allergies', index: number) => {
    if (section === 'conditions') {
      setConditions(conditions.filter((_, i) => i !== index));
    } else {
      setAllergies(allergies.filter((_, i) => i !== index));
    }
    if (editingItem && editingItem.section === section && editingItem.index === index) {
      setEditingItem(null);
    }
  };

  const commitInlineEdit = () => {
    if (!editingItem) return;
    const trimmed = editingItem.value.trim();
    if (!trimmed) {
      setEditingItem(null);
      return;
    }

    const updateList = (list: string[]) => {
      const duplicate = list.some(
        (item, idx) => idx !== editingItem.index && item.toLowerCase() === trimmed.toLowerCase(),
      );
      if (duplicate) return list.filter((_, idx) => idx !== editingItem.index);
      return list.map((item, idx) => (idx === editingItem.index ? trimmed : item));
    };

    if (editingItem.section === 'conditions') {
      setConditions((prev) => updateList(prev));
    } else {
      setAllergies((prev) => updateList(prev));
    }
    setEditingItem(null);
  };

  const handleSaveMedicalHistory = async () => {
    setSavingMedicalHistory(true);
    try {
      const res = await fetch(`/api/patients/${patient.id}/medical-history`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chronic_conditions: conditions,
          allergies,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        chronic_conditions?: string[];
        allergies?: string[];
        updated_at?: string | null;
        message?: string;
      };
      if (!res.ok) {
        setToast({ open: true, title: json.message ?? t('common.error'), variant: 'error' });
        return;
      }
      const nextConditions = Array.isArray(json.chronic_conditions) ? json.chronic_conditions : conditions;
      const nextAllergies = Array.isArray(json.allergies) ? json.allergies : allergies;
      setSavedConditions(nextConditions);
      setConditions(nextConditions);
      setSavedAllergies(nextAllergies);
      setAllergies(nextAllergies);
      if (json.updated_at !== undefined) setMedicalUpdatedAt(json.updated_at);
      setToast({ open: true, title: t('patients.medicalHistorySaved'), variant: 'success' });
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setSavingMedicalHistory(false);
    }
  };

  const GENDER_LABELS: Record<string, string> = {
    male: t('patients.male'),
    female: t('patients.female'),
    other: t('patients.other'),
    unspecified: t('patients.unspecified'),
  };

  const notesDirty = noteText !== savedNote;
  const clinicalNotesDirty = clinicalNoteText !== savedClinicalNote;
  const medicalHistoryDirty =
    JSON.stringify(conditions) !== JSON.stringify(savedConditions) ||
    JSON.stringify(allergies) !== JSON.stringify(savedAllergies);
  const medicalHistoryCount = conditions.length + allergies.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <PatientAvatar name={patient.name} seed={patient.id} size="lg" shape="rounded" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{patient.name}</h1>
            <div className="mt-1">
              <Badge variant={patient.status === 'active' ? 'success' : 'default'}>
                {patient.status === 'active' ? t('common.active') : t('common.inactive')}
              </Badge>
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          {!limited && (
            <Button type="button" onClick={handleEdit}>
              <User className="me-2 h-4 w-4" />
              {t('common.edit')}
            </Button>
          )}
          <Button type="button" variant="outline" onClick={() => router.back()}>
            {t('common.back')}
          </Button>
        </div>
      </div>

      {canViewMedicalHistory && (
        <div
          role="tablist"
          aria-label={patient.name}
          className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'profile'}
            onClick={() => setActiveTab('profile')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === 'profile'
                ? 'bg-[#0E7A8B] text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            <User className="h-4 w-4" />
            <span>{t('patients.profileTab')}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'medical_history'}
            onClick={() => setActiveTab('medical_history')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === 'medical_history'
                ? 'bg-[#0E7A8B] text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            <HeartPulse className="h-4 w-4" />
            <span>{t('patients.medicalHistoryTab')}</span>
            <span
              className={`rounded-lg px-1.5 py-0.5 text-xs tabular-nums ${
                activeTab === 'medical_history'
                  ? 'bg-white/20 text-white'
                  : 'bg-white text-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              {medicalHistoryCount}
            </span>
          </button>
        </div>
      )}

      {(!canViewMedicalHistory || activeTab === 'profile') && (
        <div className="space-y-6">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <Card className="p-4">
              <div className="flex items-center gap-3">
                <PatientAvatar name={patient.name} seed={patient.id} size="sm" shape="rounded" />
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{t('patients.name')}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{patient.name}</p>
                </div>
              </div>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  <Phone className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{t('patients.phone')}</p>
                  <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {patient.phone ?? t('patients.notAvailable')}
                  </p>
                </div>
              </div>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  <Mail className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{t('patients.email')}</p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {patient.email ?? t('patients.notAvailable')}
                  </p>
                </div>
              </div>
            </Card>
            {!limited && (
              <>
                <Card className="p-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{t('patients.birthDate')}</p>
                      <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {patient.birth_date ?? t('patients.notAvailable')}
                      </p>
                    </div>
                  </div>
                </Card>
                <Card className="p-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{t('patients.gender')}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {GENDER_LABELS[patient.gender ?? 'unspecified'] ?? t('patients.unspecified')}
                      </p>
                    </div>
                  </div>
                </Card>
                <Card className="p-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{t('patients.language')}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {patient.language === 'ar' ? t('patients.arabic') : t('patients.english')}
                      </p>
                    </div>
                  </div>
                </Card>
              </>
            )}
          </div>

          {/* Patient-Specific Notes (shared across reception and doctor dashboards) */}
          <Card className="p-5">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0E7A8B]/10 text-[#0E7A8B] dark:bg-[#0E7A8B]/20 dark:text-[#3FA7B6]">
                  <FileText className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {t('patients.patientNotesTitle')}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('patients.patientNotesDesc')}</p>
                </div>
              </div>
              {noteUpdatedAt && (
                <span className="text-xs tabular-nums text-slate-400 dark:text-slate-500">
                  {t('patients.lastUpdated')}: {new Date(noteUpdatedAt).toLocaleString(locale)}
                </span>
              )}
            </div>

            <div className="space-y-3">
              <textarea
                id="patient-specific-notes"
                aria-label={t('patients.patientNotesTitle')}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                rows={4}
                maxLength={2000}
                placeholder={t('patients.patientNotesPlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#0E7A8B] focus:outline-none focus:ring-2 focus:ring-[#0E7A8B]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#3FA7B6] dark:focus:ring-[#3FA7B6]/20"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs tabular-nums text-slate-400 dark:text-slate-500">
                  {noteText.length}/2000
                </span>
                <div className="flex items-center gap-2">
                  {notesDirty && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={savingNote}
                      onClick={() => setNoteText(savedNote)}
                    >
                      {t('common.cancel')}
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    loading={savingNote}
                    disabled={!notesDirty}
                    onClick={() => void handleSaveNotes()}
                  >
                    <Save className="me-1.5 h-3.5 w-3.5" />
                    {t('patients.saveNotes')}
                  </Button>
                </div>
              </div>
            </div>
          </Card>

          {!limited && (
            <div className="grid gap-6 sm:grid-cols-2">
              <Card className="p-4">
                <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
                  {t('patients.emergencyContact')}
                </h3>
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                    <User className="h-4 w-4 shrink-0" />
                    <span>{patient.emergency_contact_name ?? t('patients.notAvailable')}</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm tabular-nums text-slate-600 dark:text-slate-400">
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
                <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">{t('patients.consent')}</h3>
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                    <span
                      className={`h-3 w-3 rounded-full ${patient.consent_for_treatment ? 'bg-emerald-500' : 'bg-slate-400'}`}
                    />
                    <span>
                      {t('patients.consentTreatment')}:{' '}
                      {patient.consent_for_treatment ? t('patients.yes') : t('patients.no')}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                    <span
                      className={`h-3 w-3 rounded-full ${patient.consent_for_data_processing ? 'bg-emerald-500' : 'bg-slate-400'}`}
                    />
                    <span>
                      {t('patients.consentDataProcessing')}:{' '}
                      {patient.consent_for_data_processing ? t('patients.yes') : t('patients.no')}
                    </span>
                  </div>
                </div>
              </Card>
            </div>
          )}

          {!limited && (
            <Card className="p-5">
              <div className="mb-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t('patients.clinicalNotes')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('patients.clinicalNotesDesc')}</p>
              </div>
              <div className="space-y-3">
                <textarea
                  id="patient-clinical-notes"
                  aria-label={t('patients.clinicalNotes')}
                  value={clinicalNoteText}
                  onChange={(e) => setClinicalNoteText(e.target.value)}
                  rows={3}
                  maxLength={2000}
                  placeholder={t('patients.clinicalNotesPlaceholder')}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#0E7A8B] focus:outline-none focus:ring-2 focus:ring-[#0E7A8B]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#3FA7B6] dark:focus:ring-[#3FA7B6]/20"
                />
                <div className="flex items-center justify-end gap-2">
                  {clinicalNotesDirty && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={savingClinicalNote}
                      onClick={() => setClinicalNoteText(savedClinicalNote)}
                    >
                      {t('common.cancel')}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={savingClinicalNote}
                    disabled={!clinicalNotesDirty}
                    onClick={() => void handleSaveClinicalNotes()}
                  >
                    <Save className="me-1.5 h-3.5 w-3.5" />
                    {t('patients.saveNotes')}
                  </Button>
                </div>
              </div>
            </Card>
          )}

          {!limited && (patient.address || patient.city || patient.country) && (
            <Card className="p-4">
              <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">{t('patients.address')}</h3>
              <div className="space-y-2">
                {patient.address && (
                  <div className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-400">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{patient.address}</span>
                  </div>
                )}
                {(patient.city || patient.country) && (
                  <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                    <span>{[patient.city, patient.country].filter(Boolean).join(', ')}</span>
                  </div>
                )}
              </div>
            </Card>
          )}

          <Card className="p-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">{t('patients.metadata')}</h3>
            <div className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <div className="flex justify-between">
                <span>{t('patients.createdAt')}</span>
                <span className="tabular-nums">{new Date(patient.created_at).toLocaleDateString(locale)}</span>
              </div>
              {!limited && patient.updated_at && (
                <div className="flex justify-between">
                  <span>{t('patients.updatedAt')}</span>
                  <span className="tabular-nums">{new Date(patient.updated_at).toLocaleDateString(locale)}</span>
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      {canViewMedicalHistory && activeTab === 'medical_history' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/40">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {t('patients.medicalHistoryTitle')}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {canEditMedicalHistory
                  ? t('patients.medicalHistoryDoctorHint')
                  : t('patients.medicalHistoryReadOnlyHint')}
              </p>
            </div>
            {medicalUpdatedAt && (
              <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {t('patients.lastUpdated')}: {new Date(medicalUpdatedAt).toLocaleString(locale)}
              </span>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Chronic Conditions */}
            <Card className="p-5">
              <div className="mb-4 flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0E7A8B]/10 text-[#0E7A8B] dark:bg-[#0E7A8B]/20 dark:text-[#3FA7B6]">
                  <HeartPulse className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {t('patients.chronicConditionsTitle')}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('patients.chronicConditionsDesc')}
                  </p>
                </div>
              </div>

              {canEditMedicalHistory && (
                <div className="mb-4 flex gap-2">
                  <input
                    type="text"
                    value={newCondition}
                    onChange={(e) => setNewCondition(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addMedicalEntry('conditions');
                      }
                    }}
                    maxLength={150}
                    placeholder={t('patients.addConditionPlaceholder')}
                    aria-label={t('patients.addConditionPlaceholder')}
                    className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E7A8B] focus:outline-none focus:ring-2 focus:ring-[#0E7A8B]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={!newCondition.trim()}
                    onClick={() => addMedicalEntry('conditions')}
                  >
                    <Plus className="me-1 h-4 w-4" />
                    {t('patients.addItem')}
                  </Button>
                </div>
              )}

              {conditions.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 px-3.5 py-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  {t('patients.noChronicConditions')}
                </p>
              ) : (
                <ul className="space-y-2">
                  {conditions.map((item, idx) => {
                    const isEditing = editingItem?.section === 'conditions' && editingItem.index === idx;
                    return (
                      <li
                        key={`${item}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900"
                      >
                        {isEditing ? (
                          <div className="flex flex-1 items-center gap-2">
                            <input
                              type="text"
                              value={editingItem.value}
                              onChange={(e) =>
                                setEditingItem((prev) => (prev ? { ...prev, value: e.target.value } : null))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  commitInlineEdit();
                                } else if (e.key === 'Escape') {
                                  setEditingItem(null);
                                }
                              }}
                              maxLength={150}
                              autoFocus
                              className="h-8 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:border-[#0E7A8B] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                            <button
                              type="button"
                              onClick={commitInlineEdit}
                              aria-label={t('common.save')}
                              className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                            >
                              <Check className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingItem(null)}
                              aria-label={t('common.cancel')}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <span className="text-sm font-medium text-slate-900 dark:text-white">{item}</span>
                            {canEditMedicalHistory && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setEditingItem({ section: 'conditions', index: idx, value: item })}
                                  aria-label={t('common.edit')}
                                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeMedicalEntry('conditions', idx)}
                                  aria-label={t('patients.removeItem')}
                                  className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            {/* Allergies */}
            <Card className="p-5">
              <div className="mb-4 flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400">
                  <ShieldAlert className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {t('patients.allergiesTitle')}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('patients.allergiesDesc')}
                  </p>
                </div>
              </div>

              {canEditMedicalHistory && (
                <div className="mb-4 flex gap-2">
                  <input
                    type="text"
                    value={newAllergy}
                    onChange={(e) => setNewAllergy(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addMedicalEntry('allergies');
                      }
                    }}
                    maxLength={150}
                    placeholder={t('patients.addAllergyPlaceholder')}
                    aria-label={t('patients.addAllergyPlaceholder')}
                    className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E7A8B] focus:outline-none focus:ring-2 focus:ring-[#0E7A8B]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={!newAllergy.trim()}
                    onClick={() => addMedicalEntry('allergies')}
                  >
                    <Plus className="me-1 h-4 w-4" />
                    {t('patients.addItem')}
                  </Button>
                </div>
              )}

              {allergies.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 px-3.5 py-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  {t('patients.noAllergies')}
                </p>
              ) : (
                <ul className="space-y-2">
                  {allergies.map((item, idx) => {
                    const isEditing = editingItem?.section === 'allergies' && editingItem.index === idx;
                    return (
                      <li
                        key={`${item}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/40 px-3.5 py-2.5 dark:border-amber-900/50 dark:bg-amber-950/20"
                      >
                        {isEditing ? (
                          <div className="flex flex-1 items-center gap-2">
                            <input
                              type="text"
                              value={editingItem.value}
                              onChange={(e) =>
                                setEditingItem((prev) => (prev ? { ...prev, value: e.target.value } : null))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  commitInlineEdit();
                                } else if (e.key === 'Escape') {
                                  setEditingItem(null);
                                }
                              }}
                              maxLength={150}
                              autoFocus
                              className="h-8 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:border-[#0E7A8B] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                            <button
                              type="button"
                              onClick={commitInlineEdit}
                              aria-label={t('common.save')}
                              className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                            >
                              <Check className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingItem(null)}
                              aria-label={t('common.cancel')}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <span className="text-sm font-medium text-slate-900 dark:text-white">{item}</span>
                            {canEditMedicalHistory && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setEditingItem({ section: 'allergies', index: idx, value: item })}
                                  aria-label={t('common.edit')}
                                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeMedicalEntry('allergies', idx)}
                                  aria-label={t('patients.removeItem')}
                                  className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>

          {canEditMedicalHistory && (
            <div className="flex flex-wrap items-center justify-end gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
              {medicalHistoryDirty && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={savingMedicalHistory}
                  onClick={() => {
                    setConditions(savedConditions);
                    setAllergies(savedAllergies);
                    setEditingItem(null);
                  }}
                >
                  {t('common.cancel')}
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                loading={savingMedicalHistory}
                disabled={!medicalHistoryDirty}
                onClick={() => void handleSaveMedicalHistory()}
              >
                <Save className="me-1.5 h-3.5 w-3.5" />
                {t('patients.saveMedicalHistory')}
              </Button>
            </div>
          )}
        </div>
      )}

      <Toast
        open={toast.open}
        onOpenChange={(open) => setToast({ ...toast, open })}
        title={toast.title}
        variant={toast.variant}
      />
    </div>
  );
}
