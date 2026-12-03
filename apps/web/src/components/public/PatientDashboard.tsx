'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  Activity,
  AlertTriangle,
  CalendarCheck2,
  CalendarClock,
  CalendarX2,
  Check,
  Clock,
  Download,
  FileText,
  HeartPulse,
  Loader2,
  Map as MapIcon,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import { addDays, format } from 'date-fns';
import { Link } from '@/lib/i18n/config';
import { NearbyClinicsMapPanel } from '@/components/reception/NearbyClinicsMapPanel';
import { usePlatformSettings } from '@/lib/usePlatformSettings';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Toast } from '@/components/ui/Toast';

interface PortalAppointment {
  id: string;
  appointment_number: string;
  status: string;
  start_time: string;
  end_time: string;
  timezone: string;
  notes?: string | null;
  doctors: { id: string; name: string } | null;
  services: { id: string; name: string; name_ar?: string | null; duration_minutes: number; price: number | null } | null;
  clinics: { id: string; slug: string; name: string; address: string | null; city: string | null; phone: string | null } | null;
}

interface MedicalSummary {
  blood_type: string | null;
  allergies: string[];
  chronic_conditions: string[];
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  insurance_provider: string | null;
  insurance_number: string | null;
  updated_at: string | null;
}

interface MedicalRecordItem {
  id: string;
  clinic_id: string;
  clinic_name: string | null;
  doctor_name: string | null;
  record_type: string;
  title: string;
  content: string | null;
  created_at: string;
}

interface PatientDocumentItem {
  id: string;
  clinic_id: string;
  clinic_name: string | null;
  medical_record_id: string | null;
  medical_record_title: string | null;
  file_name: string;
  file_type: string;
  file_size: number | null;
  created_at: string;
}

interface Slot {
  start_time: string;
  end_time: string;
}

interface PatientIdentity {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
}

interface TriageServiceOption {
  key: string;
  serviceId?: string;
  clinicSlug?: string | null;
  clinicName?: string | null;
  name: string;
  nameAr?: string | null;
  durationMinutes: number;
}

interface PatientTriageResult {
  urgency: 'routine' | 'priority' | 'urgent';
  suggested_duration_minutes: number;
  suggested_buffer_minutes: number;
  red_flags: string[];
  rationale: string;
  rationale_ar: string;
  advisory_note: string;
}

type DashboardTab = 'appointments' | 'medical_history' | 'documents' | 'nearby_map' | 'ai_triage';

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function PatientDashboard() {
  const t = useTranslations('public.patient');
  const tAll = useTranslations();
  const locale = useLocale();

  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({
    open: false,
    title: '',
  });

  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [patientIdentity, setPatientIdentity] = useState<PatientIdentity | null>(null);
  const [activeTab, setActiveTab] = useState<DashboardTab>('appointments');
  const [loading, setLoading] = useState(true);

  const [upcoming, setUpcoming] = useState<PortalAppointment[]>([]);
  const [past, setPast] = useState<PortalAppointment[]>([]);
  const [summary, setSummary] = useState<MedicalSummary>({
    blood_type: null,
    allergies: [],
    chronic_conditions: [],
    emergency_contact_name: null,
    emergency_contact_phone: null,
    insurance_provider: null,
    insurance_number: null,
    updated_at: null,
  });
  const [records, setRecords] = useState<MedicalRecordItem[]>([]);
  const [documents, setDocuments] = useState<PatientDocumentItem[]>([]);

  // Interactive chronic conditions & allergies (mirrored from doctor's PatientProfile view)
  const [savedConditions, setSavedConditions] = useState<string[]>([]);
  const [conditions, setConditions] = useState<string[]>([]);
  const [savedAllergies, setSavedAllergies] = useState<string[]>([]);
  const [allergies, setAllergies] = useState<string[]>([]);
  const [medicalUpdatedAt, setMedicalUpdatedAt] = useState<string | null>(null);
  const [savingMedicalHistory, setSavingMedicalHistory] = useState(false);
  const [newCondition, setNewCondition] = useState('');
  const [newAllergy, setNewAllergy] = useState('');
  const [editingItem, setEditingItem] = useState<{
    section: 'conditions' | 'allergies';
    index: number;
    value: string;
  } | null>(null);

  // Reschedule modal
  const [rescheduling, setRescheduling] = useState<PortalAppointment | null>(null);
  const [reschedDate, setReschedDate] = useState('');
  const [reschedSlots, setReschedSlots] = useState<Slot[]>([]);
  const [reschedSlot, setReschedSlot] = useState('');
  const [reschedBusy, setReschedBusy] = useState(false);
  const [reschedError, setReschedError] = useState('');

  // Cancel modal
  const [cancelling, setCancelling] = useState<PortalAppointment | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState('');

  // Document viewer / signed download modal
  const [docBusyId, setDocBusyId] = useState<string | null>(null);
  const [docError, setDocError] = useState('');
  const [activeDocPreview, setActiveDocPreview] = useState<{
    doc: PatientDocumentItem;
    signedUrl: string;
    fileType: string;
  } | null>(null);

  // Patient AI Triage state
  const platformSettings = usePlatformSettings();
  const [publicServices, setPublicServices] = useState<TriageServiceOption[]>([]);
  const [selectedServiceKey, setSelectedServiceKey] = useState('');
  const [triageSymptoms, setTriageSymptoms] = useState('');
  const [triageLoading, setTriageLoading] = useState(false);
  const [triageError, setTriageError] = useState('');
  const [triageResult, setTriageResult] = useState<PatientTriageResult | null>(null);

  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => addDays(new Date(), i)), []);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const [meRes, upcomingRes, pastRes, historyRes] = await Promise.all([
        fetch('/api/public/auth/me', { cache: 'no-store' }),
        fetch('/api/public/patient/appointments?scope=upcoming', { cache: 'no-store' }),
        fetch('/api/public/patient/appointments?scope=past', { cache: 'no-store' }),
        fetch('/api/public/patient/medical-history', { cache: 'no-store' }),
      ]);

      if (meRes.status === 401 || upcomingRes.status === 401) {
        setSignedIn(false);
        return;
      }

      const [meJson, upcomingJson, pastJson, historyJson] = await Promise.all([
        meRes.json().catch(() => ({})),
        upcomingRes.json().catch(() => ({})),
        pastRes.json().catch(() => ({})),
        historyRes.json().catch(() => ({})),
      ]);

      setPatientIdentity((meJson.data?.patient as PatientIdentity | null) ?? null);
      setUpcoming((upcomingJson.data as PortalAppointment[] | undefined) ?? []);
      setPast((pastJson.data as PortalAppointment[] | undefined) ?? []);

      if (historyRes.ok && historyJson?.data) {
        const nextSummary = (historyJson.data.summary as MedicalSummary | undefined) ?? {
          blood_type: null,
          allergies: [],
          chronic_conditions: [],
          emergency_contact_name: null,
          emergency_contact_phone: null,
          insurance_provider: null,
          insurance_number: null,
          updated_at: null,
        };
        setSummary(nextSummary);
        const nextConditions = Array.isArray(nextSummary.chronic_conditions) ? nextSummary.chronic_conditions : [];
        const nextAllergies = Array.isArray(nextSummary.allergies) ? nextSummary.allergies : [];
        setSavedConditions(nextConditions);
        setConditions(nextConditions);
        setSavedAllergies(nextAllergies);
        setAllergies(nextAllergies);
        setMedicalUpdatedAt(nextSummary.updated_at ?? null);
        setEditingItem(null);
        setRecords((historyJson.data.records as MedicalRecordItem[] | undefined) ?? []);
        setDocuments((historyJson.data.documents as PatientDocumentItem[] | undefined) ?? []);
      }
      setSignedIn(true);
    } catch {
      setSignedIn(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
    void fetch('/api/public/search?type=service&page_size=50', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          json: {
            data?: Array<{
              id: string;
              name: string;
              name_ar?: string | null;
              clinic_slug?: string | null;
              clinic_name?: string | null;
              duration_minutes?: number | null;
            }>;
          } | null,
        ) => {
          const rows = Array.isArray(json?.data) ? json.data : [];
          if (rows.length > 0) {
            setPublicServices(
              rows.map((row) => ({
                key: `svc:${row.id}`,
                serviceId: row.id,
                clinicSlug: row.clinic_slug ?? null,
                clinicName: row.clinic_name ?? null,
                name: row.name,
                nameAr: row.name_ar ?? null,
                durationMinutes: typeof row.duration_minutes === 'number' && row.duration_minutes > 0 ? row.duration_minutes : 30,
              })),
            );
          }
        },
      )
      .catch(() => undefined);
  }, [loadDashboard]);

  useEffect(() => {
    if (!rescheduling) return;
    setReschedDate('');
    setReschedSlots([]);
    setReschedSlot('');
    setReschedError('');
  }, [rescheduling]);

  const fetchRescheduleSlots = async (date: string) => {
    if (!rescheduling?.clinics?.slug || !rescheduling.doctors?.id || !rescheduling.services?.id) return;
    setReschedBusy(true);
    setReschedError('');
    setReschedSlot('');
    try {
      const res = await fetch(
        `/api/public/slots?clinic_slug=${rescheduling.clinics.slug}&doctor_id=${rescheduling.doctors.id}&service_id=${rescheduling.services.id}&date=${date}`,
      );
      const json = await res.json();
      if (!res.ok) {
        setReschedError(json.message ?? t('errors.slotsFailed'));
      } else {
        setReschedSlots(json.data?.slots ?? []);
      }
    } catch {
      setReschedError(t('errors.slotsFailed'));
    } finally {
      setReschedBusy(false);
    }
  };

  const handleReschedule = async () => {
    if (!rescheduling || !reschedSlot) return;
    setReschedBusy(true);
    setReschedError('');
    try {
      const res = await fetch(`/api/public/patient/appointments/${rescheduling.id}/reschedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: reschedDate, start_time: reschedSlot }),
      });
      const json = await res.json();
      if (!res.ok) {
        setReschedError(json.message ?? t('errors.rescheduleFailed'));
        return;
      }
      setRescheduling(null);
      void loadDashboard();
    } finally {
      setReschedBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!cancelling || cancelReason.trim().length < 2) return;
    setCancelBusy(true);
    setCancelError('');
    try {
      const res = await fetch(`/api/public/patient/appointments/${cancelling.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: cancelReason.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setCancelError(json.message ?? t('errors.cancelFailed'));
        return;
      }
      setCancelling(null);
      setCancelReason('');
      void loadDashboard();
    } finally {
      setCancelBusy(false);
    }
  };

  const handleOpenDocument = async (doc: PatientDocumentItem) => {
    setDocBusyId(doc.id);
    setDocError('');
    try {
      const res = await fetch(`/api/public/patient/documents/${doc.id}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.data?.signedUrl) {
        setDocError(json.message ?? t('dashboard.documentLoadFailed'));
        return;
      }
      setActiveDocPreview({
        doc,
        signedUrl: String(json.data.signedUrl),
        fileType: String(json.data.fileType ?? doc.file_type ?? ''),
      });
    } catch {
      setDocError(t('dashboard.documentLoadFailed'));
    } finally {
      setDocBusyId(null);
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
      const res = await fetch('/api/public/patient/medical-history', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chronic_conditions: conditions,
          allergies,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        data?: {
          chronic_conditions?: string[];
          allergies?: string[];
          updated_at?: string | null;
        };
        message?: string;
      };
      if (!res.ok) {
        setToast({
          open: true,
          title: json.message ?? t('dashboard.medicalHistorySaveFailed'),
          variant: 'error',
        });
        return;
      }
      const nextConditions = Array.isArray(json.data?.chronic_conditions)
        ? json.data.chronic_conditions
        : conditions;
      const nextAllergies = Array.isArray(json.data?.allergies) ? json.data.allergies : allergies;
      const nextUpdatedAt = json.data?.updated_at ?? new Date().toISOString();
      setSavedConditions(nextConditions);
      setConditions(nextConditions);
      setSavedAllergies(nextAllergies);
      setAllergies(nextAllergies);
      setMedicalUpdatedAt(nextUpdatedAt);
      setSummary((prev) => ({
        ...prev,
        chronic_conditions: nextConditions,
        allergies: nextAllergies,
        updated_at: nextUpdatedAt,
      }));
      setToast({ open: true, title: tAll('patients.medicalHistorySaved'), variant: 'success' });
    } catch {
      setToast({ open: true, title: t('dashboard.medicalHistorySaveFailed'), variant: 'error' });
    } finally {
      setSavingMedicalHistory(false);
    }
  };

  const availableTriageServices = useMemo<TriageServiceOption[]>(() => {
    if (publicServices.length > 0) return publicServices;
    return platformSettings.managed_services
      .filter((s) => s.active)
      .map((s) => ({
        key: `preset:${s.id}`,
        name: s.name_en,
        nameAr: s.name_ar,
        durationMinutes: s.default_duration_minutes,
      }));
  }, [publicServices, platformSettings.managed_services]);

  const selectedTriageService = useMemo(
    () => availableTriageServices.find((s) => s.key === selectedServiceKey) ?? availableTriageServices[0] ?? null,
    [availableTriageServices, selectedServiceKey],
  );

  const handleRunPatientTriage = async () => {
    setTriageError('');
    if (!selectedTriageService || triageSymptoms.trim().length < 3) {
      setTriageError(t('dashboard.aiTriage.inputRequired'));
      return;
    }

    setTriageLoading(true);
    try {
      const res = await fetch('/api/public/patient/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symptoms: triageSymptoms.trim(),
          service_id: selectedTriageService.serviceId,
          service_name: locale === 'ar' && selectedTriageService.nameAr ? selectedTriageService.nameAr : selectedTriageService.name,
          clinic_slug: selectedTriageService.clinicSlug ?? undefined,
          default_duration_minutes: selectedTriageService.durationMinutes,
          locale: locale === 'ar' ? 'ar' : 'en',
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        data?: PatientTriageResult;
        message?: string;
      };
      if (!res.ok || !json.data) {
        setTriageError(json.message ?? t('dashboard.aiTriage.failed'));
        return;
      }
      setTriageResult(json.data);
    } catch {
      setTriageError(t('dashboard.aiTriage.failed'));
    } finally {
      setTriageLoading(false);
    }
  };

  const medicalHistoryDirty =
    JSON.stringify(conditions) !== JSON.stringify(savedConditions) ||
    JSON.stringify(allergies) !== JSON.stringify(savedAllergies);

  const statusLabel = (status: string) => t(`status.${status}`, { defaultValue: status });

  if (signedIn === false) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0E7A8B]/10 text-[#0E7A8B] dark:bg-[#0E7A8B]/20 dark:text-[#3FA7B6]">
            <Stethoscope className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">{t('dashboard.signInTitle')}</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t('dashboard.signInHint')}</p>
          <Link
            href="/patient/login?redirect=/patient/dashboard"
            className="mt-6 inline-block rounded-xl bg-[#0E7A8B] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0B5E6B]"
          >
            {t('signIn')}
          </Link>
        </div>
      </div>
    );
  }

  const nextAppointment = upcoming[0] ?? null;

  return (
    <div className="mx-auto max-w-6xl px-3 pb-20 sm:px-4 sm:pb-16">
      {/* Header */}
      <div className="mt-5 flex flex-col gap-4 sm:mt-6 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0E7A8B] dark:text-[#3FA7B6]">
            {t('dashboard.portalLabel')}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
            {patientIdentity?.name
              ? t('dashboard.welcomeUser', { name: patientIdentity.name })
              : t('dashboard.title')}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('dashboard.subtitle')}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5">
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="inline-flex min-h-[44px] touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{t('refresh')}</span>
          </button>
          <Link
            href="/patient/settings"
            className="inline-flex min-h-[44px] touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            <span>{t('settings')}</span>
          </Link>
          <Link
            href="/search"
            className="col-span-2 inline-flex min-h-[44px] touch-manipulation items-center justify-center gap-1.5 rounded-xl bg-[#0E7A8B] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0B5E6B] sm:col-span-1"
          >
            <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />
            <span>{t('bookNew')}</span>
          </Link>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{t('dashboard.kpiUpcoming')}</span>
            <CalendarClock className="h-4 w-4 text-[#0E7A8B] dark:text-[#3FA7B6]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">{upcoming.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{t('dashboard.kpiPast')}</span>
            <CalendarCheck2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">{past.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{t('dashboard.kpiRecords')}</span>
            <HeartPulse className="h-4 w-4 text-rose-500 dark:text-rose-400" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">{records.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{t('dashboard.kpiDocuments')}</span>
            <FileText className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">{documents.length}</p>
        </div>
      </div>

      {/* Tabs */}
      <div
        className="mt-6 flex items-center gap-1.5 overflow-x-auto rounded-xl bg-slate-100 p-1.5 text-sm font-medium snap-x snap-mandatory touch-pan-x sm:overflow-visible dark:bg-slate-800"
        role="tablist"
        aria-label={t('dashboard.sectionsLabel')}
      >
        {(
          [
            { id: 'appointments', icon: CalendarClock, label: t('dashboard.tabs.appointments') },
            { id: 'ai_triage', icon: Sparkles, label: t('dashboard.tabs.aiTriage') },
            { id: 'medical_history', icon: Activity, label: t('dashboard.tabs.medicalHistory') },
            { id: 'documents', icon: FileText, label: t('dashboard.tabs.documents') },
            { id: 'nearby_map', icon: MapIcon, label: t('tab.nearby_map') },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`flex min-h-[44px] shrink-0 snap-start touch-manipulation items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2.5 transition-colors sm:flex-1 ${
                active
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#0E7A8B] dark:text-[#3FA7B6]' : ''}`} aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="mt-12 flex justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-[#0E7A8B] dark:text-[#3FA7B6]" aria-label={t('loading')} />
        </div>
      ) : (
        <div className="mt-6">
          {/* TAB 1: APPOINTMENTS */}
          {activeTab === 'appointments' && (
            <div className="space-y-6">
              {nextAppointment && (
                <section
                  aria-label={t('dashboard.nextVisit')}
                  className="rounded-2xl border border-[#0E7A8B]/25 bg-gradient-to-br from-[#0E7A8B]/8 via-white to-white p-5 shadow-2xs dark:border-[#3FA7B6]/30 dark:from-[#0E7A8B]/15 dark:via-slate-900 dark:to-slate-900"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#0E7A8B] dark:text-[#3FA7B6]">
                        <CalendarCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {t('dashboard.nextVisit')}
                      </span>
                      <h2 className="mt-1.5 text-lg font-bold text-slate-900 dark:text-slate-100">
                        {nextAppointment.services?.name} — {nextAppointment.doctors?.name}
                      </h2>
                      <p className="mt-1 text-sm tabular-nums text-slate-600 dark:text-slate-300">
                        {format(new Date(nextAppointment.start_time), 'EEEE, dd MMMM yyyy')} ·{' '}
                        {format(new Date(nextAppointment.start_time), 'HH:mm')}
                      </p>
                      {nextAppointment.clinics && (
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {nextAppointment.clinics.name}
                            {nextAppointment.clinics.city ? ` — ${nextAppointment.clinics.city}` : ''}
                          </span>
                        </p>
                      )}
                    </div>
                    <span className="rounded-xl border border-[#0E7A8B]/25 bg-white px-3 py-1 text-xs font-semibold text-[#0E7A8B] dark:border-[#3FA7B6]/30 dark:bg-slate-800 dark:text-[#3FA7B6]">
                      {statusLabel(nextAppointment.status)}
                    </span>
                  </div>
                </section>
              )}

              {/* Upcoming List */}
              <section>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{t('tab.upcoming')}</h2>
                  <Link
                    href="/patient/appointments"
                    className="text-xs font-semibold text-[#0E7A8B] hover:underline dark:text-[#3FA7B6]"
                  >
                    {t('dashboard.openFullAppointments')}
                  </Link>
                </div>

                {upcoming.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-8 text-center dark:border-slate-800 dark:bg-slate-900/40">
                    <CalendarClock className="mx-auto h-9 w-9 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                    <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{t('noUpcoming')}</p>
                    <Link
                      href="/search"
                      className="mt-4 inline-block rounded-xl bg-[#0E7A8B] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0B5E6B]"
                    >
                      {t('bookNew')}
                    </Link>
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {upcoming.map((appt) => {
                      const start = new Date(appt.start_time);
                      const canModify = appt.status === 'pending' || appt.status === 'confirmed';
                      return (
                        <li
                          key={appt.id}
                          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {appt.services?.name}{' '}
                                <span className="font-normal text-slate-500 dark:text-slate-400">
                                  — {appt.doctors?.name}
                                </span>
                              </p>
                              <p className="mt-0.5 text-sm tabular-nums text-slate-600 dark:text-slate-400">
                                {format(start, 'EEEE, dd MMMM yyyy')} · {format(start, 'HH:mm')}
                              </p>
                              <p className="mt-0.5 font-mono text-xs text-slate-400 dark:text-slate-500" dir="ltr">
                                {appt.appointment_number}
                              </p>
                              {appt.clinics && (
                                <p className="mt-1 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                                  <MapPin className="h-3 w-3" aria-hidden="true" />
                                  {appt.clinics.name}
                                  {appt.clinics.city ? ` — ${appt.clinics.city}` : ''}
                                </p>
                              )}
                            </div>
                            <span className="rounded-xl border border-[#0E7A8B]/25 bg-[#0E7A8B]/10 px-3 py-1 text-xs font-semibold text-[#0E7A8B] dark:border-[#3FA7B6]/30 dark:bg-[#0E7A8B]/20 dark:text-[#3FA7B6]">
                              {statusLabel(appt.status)}
                            </span>
                          </div>

                          {canModify && (
                            <div className="mt-4 flex flex-col gap-2.5 border-t border-slate-100 pt-4 min-[380px]:flex-row dark:border-slate-800">
                              <button
                                type="button"
                                onClick={() => setRescheduling(appt)}
                                className="flex min-h-[44px] flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                              >
                                <CalendarClock className="h-4 w-4" aria-hidden="true" />
                                {t('reschedule')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setCancelling(appt)}
                                className="flex min-h-[44px] flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-red-200 px-4 py-2.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                              >
                                <CalendarX2 className="h-4 w-4" aria-hidden="true" />
                                {t('cancel')}
                              </button>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {/* Past Visits Summary */}
              {past.length > 0 && (
                <section>
                  <h2 className="mb-3 text-base font-bold text-slate-900 dark:text-slate-100">{t('tab.past')}</h2>
                  <ul className="space-y-3">
                    {past.slice(0, 6).map((appt) => {
                      const start = new Date(appt.start_time);
                      return (
                        <li
                          key={appt.id}
                          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {appt.services?.name}{' '}
                                <span className="font-normal text-slate-500 dark:text-slate-400">
                                  — {appt.doctors?.name}
                                </span>
                              </p>
                              <p className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                {format(start, 'dd MMM yyyy')} · {format(start, 'HH:mm')}
                                {appt.clinics ? ` · ${appt.clinics.name}` : ''}
                              </p>
                            </div>
                            <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {statusLabel(appt.status)}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
            </div>
          )}

          {/* TAB 2: MEDICAL HISTORY */}
          {activeTab === 'medical_history' && (
            <div className="space-y-6">
              {/* Chronic Conditions & Allergies Management — Mirrors Doctor View */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/40">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {tAll('patients.medicalHistoryTitle')}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('dashboard.medicalHistoryPatientHint')}
                  </p>
                </div>
                {medicalUpdatedAt && (
                  <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {tAll('patients.lastUpdated')}: {new Date(medicalUpdatedAt).toLocaleString(locale)}
                  </span>
                )}
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                {/* Chronic Conditions */}
                <Card className="p-5">
                  <div className="mb-4 flex items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0E7A8B]/10 text-[#0E7A8B] dark:bg-[#0E7A8B]/20 dark:text-[#3FA7B6]">
                      <HeartPulse className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {tAll('patients.chronicConditionsTitle')}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {tAll('patients.chronicConditionsDesc')}
                      </p>
                    </div>
                  </div>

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
                      placeholder={tAll('patients.addConditionPlaceholder')}
                      aria-label={tAll('patients.addConditionPlaceholder')}
                      className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E7A8B] focus:outline-none focus:ring-2 focus:ring-[#0E7A8B]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={!newCondition.trim()}
                      onClick={() => addMedicalEntry('conditions')}
                    >
                      <Plus className="me-1 h-4 w-4" aria-hidden="true" />
                      {tAll('patients.addItem')}
                    </Button>
                  </div>

                  {conditions.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 px-3.5 py-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      {tAll('patients.noChronicConditions')}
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
                                  aria-label={tAll('common.save')}
                                  className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                                >
                                  <Check className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingItem(null)}
                                  aria-label={tAll('common.cancel')}
                                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                                >
                                  <X className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </div>
                            ) : (
                              <>
                                <span className="text-sm font-medium text-slate-900 dark:text-white">{item}</span>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setEditingItem({ section: 'conditions', index: idx, value: item })}
                                    aria-label={tAll('common.edit')}
                                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                  >
                                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => removeMedicalEntry('conditions', idx)}
                                    aria-label={tAll('patients.removeItem')}
                                    className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </div>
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
                      <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {tAll('patients.allergiesTitle')}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {tAll('patients.allergiesDesc')}
                      </p>
                    </div>
                  </div>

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
                      placeholder={tAll('patients.addAllergyPlaceholder')}
                      aria-label={tAll('patients.addAllergyPlaceholder')}
                      className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E7A8B] focus:outline-none focus:ring-2 focus:ring-[#0E7A8B]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={!newAllergy.trim()}
                      onClick={() => addMedicalEntry('allergies')}
                    >
                      <Plus className="me-1 h-4 w-4" aria-hidden="true" />
                      {tAll('patients.addItem')}
                    </Button>
                  </div>

                  {allergies.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 px-3.5 py-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      {tAll('patients.noAllergies')}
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
                                  aria-label={tAll('common.save')}
                                  className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                                >
                                  <Check className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingItem(null)}
                                  aria-label={tAll('common.cancel')}
                                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                                >
                                  <X className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </div>
                            ) : (
                              <>
                                <span className="text-sm font-medium text-slate-900 dark:text-white">{item}</span>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setEditingItem({ section: 'allergies', index: idx, value: item })}
                                    aria-label={tAll('common.edit')}
                                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                  >
                                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => removeMedicalEntry('allergies', idx)}
                                    aria-label={tAll('patients.removeItem')}
                                    className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              </>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Card>
              </div>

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
                    {tAll('common.cancel')}
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  loading={savingMedicalHistory}
                  disabled={!medicalHistoryDirty}
                  onClick={() => void handleSaveMedicalHistory()}
                >
                  <Save className="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  {tAll('patients.saveMedicalHistory')}
                </Button>
              </div>

              {/* Health & Emergency Profile */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                  <ShieldCheck className="h-4 w-4 text-[#0E7A8B] dark:text-[#3FA7B6]" aria-hidden="true" />
                  {t('dashboard.healthSnapshotTitle')}
                </h2>
                <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-2.5 text-sm sm:grid-cols-2">
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500 dark:text-slate-400">{t('dashboard.bloodType')}</dt>
                      <dd className="font-semibold text-slate-900 dark:text-slate-100" dir="ltr">
                        {summary.blood_type || '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500 dark:text-slate-400">{t('dashboard.emergencyContact')}</dt>
                      <dd className="font-semibold text-slate-900 dark:text-slate-100">
                        {summary.emergency_contact_name || '—'}
                      </dd>
                    </div>
                    {summary.emergency_contact_phone && (
                      <div className="flex justify-between gap-3">
                        <dt className="text-slate-500 dark:text-slate-400">{t('dashboard.emergencyPhone')}</dt>
                        <dd className="flex items-center gap-1 font-semibold text-slate-900 dark:text-slate-100" dir="ltr">
                          <Phone className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          {summary.emergency_contact_phone}
                        </dd>
                      </div>
                    )}
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500 dark:text-slate-400">{t('dashboard.insuranceProvider')}</dt>
                      <dd className="font-semibold text-slate-900 dark:text-slate-100">
                        {summary.insurance_provider || '—'}
                      </dd>
                    </div>
                </dl>
              </section>

              {/* Clinical Records List */}
              <section>
                <h2 className="mb-3 text-base font-bold text-slate-900 dark:text-slate-100">
                  {t('dashboard.clinicalRecordsTitle')}
                </h2>
                {records.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-8 text-center dark:border-slate-800 dark:bg-slate-900/40">
                    <Activity className="mx-auto h-9 w-9 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                    <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{t('dashboard.noClinicalRecords')}</p>
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {records.map((rec) => (
                      <li
                        key={rec.id}
                        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <span className="inline-block rounded-lg bg-[#0E7A8B]/10 px-2.5 py-0.5 text-xs font-semibold text-[#0E7A8B] dark:bg-[#0E7A8B]/20 dark:text-[#3FA7B6]">
                              {rec.record_type}
                            </span>
                            <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-slate-100">{rec.title}</h3>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {rec.doctor_name ? `${rec.doctor_name} · ` : ''}
                              {rec.clinic_name ? `${rec.clinic_name} · ` : ''}
                              {format(new Date(rec.created_at), 'dd MMM yyyy')}
                            </p>
                          </div>
                        </div>
                        {rec.content && (
                          <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                            {rec.content}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}

          {/* TAB 3: DOCUMENTS */}
          {activeTab === 'documents' && (
            <div className="space-y-4">
              {docError && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                >
                  {docError}
                </p>
              )}

              {documents.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-8 text-center dark:border-slate-800 dark:bg-slate-900/40">
                  <FileText className="mx-auto h-9 w-9 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                  <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{t('dashboard.noDocuments')}</p>
                </div>
              ) : (
                <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {documents.map((doc) => (
                    <li
                      key={doc.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0E7A8B]/10 text-[#0E7A8B] dark:bg-[#0E7A8B]/20 dark:text-[#3FA7B6]">
                          <FileText className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {doc.medical_record_title || doc.file_name}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                            {doc.clinic_name ? `${doc.clinic_name} · ` : ''}
                            {formatBytes(doc.file_size)} · {format(new Date(doc.created_at), 'dd MMM yyyy')}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleOpenDocument(doc)}
                        disabled={docBusyId === doc.id}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#0E7A8B] px-3 py-1.5 text-xs font-semibold text-[#0E7A8B] hover:bg-[#0E7A8B]/5 disabled:opacity-60 dark:border-[#3FA7B6] dark:text-[#3FA7B6]"
                      >
                        {docBusyId === doc.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{t('dashboard.openDocument')}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* TAB 4: NEARBY MAP */}
          {activeTab === 'nearby_map' && <NearbyClinicsMapPanel mode="patient" />}

          {/* TAB 5: AI TRIAGE */}
          {activeTab === 'ai_triage' && (
            <div className="grid gap-5 lg:grid-cols-5">
              <Card className="p-5 lg:col-span-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0E7A8B]/10 text-[#0E7A8B] dark:bg-[#0E7A8B]/20 dark:text-[#3FA7B6]">
                    <Sparkles className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {t('dashboard.aiTriage.title')}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {t('dashboard.aiTriage.subtitle')}
                    </p>
                  </div>
                </div>

                <div className="mt-5 space-y-4">
                  <div>
                    <label
                      htmlFor="patient-triage-service"
                      className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {t('dashboard.aiTriage.serviceLabel')}
                    </label>
                    <select
                      id="patient-triage-service"
                      value={selectedTriageService?.key ?? ''}
                      onChange={(e) => {
                        setSelectedServiceKey(e.target.value);
                        setTriageResult(null);
                      }}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#0E7A8B] focus:outline-none focus:ring-2 focus:ring-[#0E7A8B]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    >
                      {availableTriageServices.map((svc) => {
                        const displayName = locale === 'ar' && svc.nameAr ? svc.nameAr : svc.name;
                        const label = svc.clinicName
                          ? `${displayName} — ${svc.clinicName} (${svc.durationMinutes}m)`
                          : `${displayName} (${svc.durationMinutes}m)`;
                        return (
                          <option key={svc.key} value={svc.key}>
                            {label}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="patient-triage-symptoms"
                      className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {t('dashboard.aiTriage.symptomsLabel')}
                    </label>
                    <textarea
                      id="patient-triage-symptoms"
                      rows={4}
                      maxLength={1500}
                      value={triageSymptoms}
                      onChange={(e) => setTriageSymptoms(e.target.value)}
                      placeholder={t('dashboard.aiTriage.symptomsPlaceholder')}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E7A8B] focus:outline-none focus:ring-2 focus:ring-[#0E7A8B]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500"
                    />
                  </div>

                  {triageError && (
                    <p
                      role="alert"
                      className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                    >
                      {triageError}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-[11px] text-slate-400 dark:text-slate-500">
                      {t('dashboard.aiTriage.disclaimer')}
                    </p>
                    <Button
                      type="button"
                      onClick={() => void handleRunPatientTriage()}
                      loading={triageLoading}
                      disabled={triageSymptoms.trim().length < 3 || !selectedTriageService}
                    >
                      <Sparkles className="me-1.5 h-4 w-4" aria-hidden="true" />
                      {t('dashboard.aiTriage.analyzeButton')}
                    </Button>
                  </div>
                </div>
              </Card>

              <Card className="p-5 lg:col-span-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t('dashboard.aiTriage.resultTitle')}
                </h3>

                {!triageResult ? (
                  <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center dark:border-slate-800">
                    <Clock className="h-7 w-7 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                    <p className="mt-2.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {t('dashboard.aiTriage.emptyHint')}
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                      <div>
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {t('dashboard.aiTriage.urgencyLabel')}
                        </p>
                        <span
                          className={`mt-1 inline-flex items-center rounded-lg px-2.5 py-0.5 text-xs font-bold uppercase ${
                            triageResult.urgency === 'urgent'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                              : triageResult.urgency === 'priority'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          }`}
                        >
                          {tAll(`reception.urgency.${triageResult.urgency}`)}
                        </span>
                      </div>

                      <div className="text-end">
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {t('dashboard.aiTriage.durationLabel')}
                        </p>
                        <p className="mt-0.5 text-lg font-bold tabular-nums text-[#0E7A8B] dark:text-[#3FA7B6]">
                          {triageResult.suggested_duration_minutes}m
                          {triageResult.suggested_buffer_minutes > 0
                            ? ` (+${triageResult.suggested_buffer_minutes}m)`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {locale === 'ar' ? triageResult.rationale_ar : triageResult.rationale}
                    </p>

                    {triageResult.red_flags.length > 0 && (
                      <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-3 dark:border-rose-900/50 dark:bg-rose-950/30">
                        <p className="flex items-center gap-1.5 text-xs font-semibold text-rose-800 dark:text-rose-300">
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{t('dashboard.aiTriage.redFlagsLabel')}</span>
                        </p>
                        <ul className="mt-1.5 list-disc space-y-0.5 ps-4 text-xs text-rose-700 dark:text-rose-300">
                          {triageResult.red_flags.map((flag, i) => (
                            <li key={`${flag}-${i}`}>{flag}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      {selectedTriageService?.clinicSlug && selectedTriageService?.serviceId ? (
                        <Link
                          href={`/clinic/${selectedTriageService.clinicSlug}/book?service=${encodeURIComponent(
                            selectedTriageService.serviceId,
                          )}&urgency=${encodeURIComponent(triageResult.urgency)}&suggested_duration=${
                            triageResult.suggested_duration_minutes
                          }&notes=${encodeURIComponent(triageSymptoms.trim().slice(0, 600))}`}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0E7A8B] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0B5E6B]"
                        >
                          <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {t('dashboard.aiTriage.proceedToBook', {
                              minutes: triageResult.suggested_duration_minutes,
                            })}
                          </span>
                        </Link>
                      ) : (
                        <Link
                          href={`/search?q=${encodeURIComponent(selectedTriageService?.name ?? '')}`}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0E7A8B] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0B5E6B]"
                        >
                          <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />
                          <span>{t('dashboard.aiTriage.findClinicsAndBook')}</span>
                        </Link>
                      )}

                      <button
                        type="button"
                        onClick={() => setActiveTab('nearby_map')}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('dashboard.aiTriage.browseNearbyMap')}</span>
                      </button>
                    </div>
                  </div>
                )}
              </Card>
            </div>
          )}
        </div>
      )}

      {/* Document Preview / Secure Download Modal */}
      {activeDocPreview && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={activeDocPreview.doc.file_name}
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white sm:rounded-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
                  {activeDocPreview.doc.medical_record_title || activeDocPreview.doc.file_name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {activeDocPreview.doc.clinic_name ?? ''} · {formatBytes(activeDocPreview.doc.file_size)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveDocPreview(null)}
                aria-label={t('close')}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto bg-slate-50 p-4 dark:bg-slate-950">
              {activeDocPreview.fileType.startsWith('image/') ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={activeDocPreview.signedUrl}
                  alt={activeDocPreview.doc.file_name}
                  className="mx-auto max-h-[55vh] rounded-xl object-contain"
                />
              ) : activeDocPreview.fileType === 'application/pdf' ? (
                <iframe
                  src={activeDocPreview.signedUrl}
                  title={activeDocPreview.doc.file_name}
                  className="h-[55vh] w-full rounded-xl border border-slate-200 bg-white dark:border-slate-800"
                />
              ) : (
                <div className="py-10 text-center text-sm text-slate-600 dark:text-slate-300">
                  {t('dashboard.downloadReadyHint')}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setActiveDocPreview(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {t('close')}
              </button>
              <a
                href={activeDocPreview.signedUrl}
                target="_blank"
                rel="noopener noreferrer"
                download={activeDocPreview.doc.file_name}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E7A8B] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#0B5E6B]"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>{t('dashboard.downloadFile')}</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Reschedule modal */}
      {rescheduling && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t('rescheduleTitle')}
        >
          <div className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-2xl sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">{t('rescheduleTitle')}</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {rescheduling.services?.name} — {rescheduling.doctors?.name}
            </p>

            <div
              className="mt-4 -mx-1 flex gap-2.5 overflow-x-auto px-1 pb-2.5 snap-x snap-mandatory touch-pan-x"
              role="radiogroup"
              aria-label={t('pickDate')}
            >
              {days.map((day) => {
                const iso = format(day, 'yyyy-MM-dd');
                const selected = reschedDate === iso;
                return (
                  <button
                    key={iso}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      setReschedDate(iso);
                      void fetchRescheduleSlots(iso);
                    }}
                    className={`flex min-h-[72px] min-w-[66px] shrink-0 snap-start touch-manipulation flex-col items-center justify-center gap-0.5 rounded-xl border px-3.5 py-2.5 transition-all active:scale-95 ${
                      selected
                        ? 'border-[#0E7A8B] bg-[#0E7A8B]/12 text-[#0E7A8B] ring-1 ring-[#0E7A8B]/30 dark:border-[#3FA7B6] dark:bg-[#0E7A8B]/20 dark:text-[#3FA7B6]'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-400'
                    }`}
                  >
                    <span className="text-[11px] font-medium opacity-75">{format(day, 'EEE')}</span>
                    <span className="text-base font-bold tabular-nums leading-tight">{format(day, 'd')}</span>
                    <span className="text-[11px] font-medium opacity-75">{format(day, 'MMM')}</span>
                  </button>
                );
              })}
            </div>

            {reschedDate && (
              <div className="mt-4">
                {reschedBusy ? (
                  <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> {t('loadingSlots')}
                  </div>
                ) : reschedError ? (
                  <p className="text-sm text-red-600 dark:text-red-400">{reschedError}</p>
                ) : reschedSlots.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">{t('noSlots')}</p>
                ) : (
                  <div className="grid grid-cols-2 min-[380px]:grid-cols-3 gap-2.5 sm:grid-cols-4" role="radiogroup" aria-label={t('pickTime')}>
                    {reschedSlots.map((slot) => {
                      const time = slot.start_time.slice(11, 16);
                      const selected = reschedSlot === slot.start_time;
                      return (
                        <button
                          key={slot.start_time}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => setReschedSlot(slot.start_time)}
                          className={`min-h-[44px] touch-manipulation rounded-xl border px-3 py-2.5 text-sm font-semibold tabular-nums transition-all active:scale-95 ${
                            selected
                              ? 'border-[#0E7A8B] bg-[#0E7A8B] text-white'
                              : 'border-slate-200 text-slate-900 hover:border-[#0E7A8B]/50 dark:border-slate-700 dark:text-slate-100 dark:hover:border-[#3FA7B6]/50'
                          }`}
                        >
                          {time}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="mt-5 flex flex-col-reverse gap-2.5 min-[380px]:flex-row min-[380px]:gap-3">
              <button
                type="button"
                onClick={() => setRescheduling(null)}
                className="min-h-[46px] flex-1 touch-manipulation rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                {t('close')}
              </button>
              <button
                type="button"
                onClick={() => void handleReschedule()}
                disabled={!reschedSlot || reschedBusy}
                className="flex min-h-[46px] flex-1 touch-manipulation items-center justify-center gap-2 rounded-xl bg-[#0E7A8B] px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#0B5E6B] disabled:opacity-50"
              >
                {reschedBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {t('confirmReschedule')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel modal */}
      {cancelling && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t('cancelTitle')}
        >
          <div className="w-full max-w-md rounded-t-2xl border border-slate-200 bg-white p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-2xl sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">{t('cancelTitle')}</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {cancelling.services?.name} — {format(new Date(cancelling.start_time), 'EEEE, dd MMMM yyyy, HH:mm')}
            </p>
            <label htmlFor="dash_cancel_reason" className="mt-4 block text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('cancelReason')} *
            </label>
            <textarea
              id="dash_cancel_reason"
              rows={3}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E7A8B] focus:outline-none focus:ring-2 focus:ring-[#0E7A8B]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
            />
            {cancelError && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{cancelError}</p>}
            <div className="mt-4 flex flex-col-reverse gap-2.5 min-[380px]:flex-row min-[380px]:gap-3">
              <button
                type="button"
                onClick={() => setCancelling(null)}
                className="min-h-[46px] flex-1 touch-manipulation rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                {t('close')}
              </button>
              <button
                type="button"
                onClick={() => void handleCancel()}
                disabled={cancelReason.trim().length < 2 || cancelBusy}
                className="flex min-h-[46px] flex-1 touch-manipulation items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-red-700 disabled:opacity-50"
              >
                {cancelBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {t('confirmCancel')}
              </button>
            </div>
          </div>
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
