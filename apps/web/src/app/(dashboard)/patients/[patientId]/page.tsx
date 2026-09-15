'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { usePermissions } from '@/lib/permissions/usePermissions';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Toast } from '@/components/ui/Toast';
import { Skeleton } from '@/components/ui/Skeleton';
import { PatientMergeModal } from '@/components/patients/PatientMergeModal';
import { ArrowLeft, Edit, UserX, Check, X, Phone, Mail, MapPin, Hash, Shield, Users } from 'lucide-react';

interface Patient {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  national_id: string | null;
  insurance_number: string | null;
  birth_date: string | null;
  gender: string | null;
  nationality: string | null;
  language: string | null;
  preferred_communication: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  notes: string | null;
  tags: string[] | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  emergency_contact_relation: string | null;
  consent_for_treatment: boolean;
  consent_for_data_processing: boolean;
  privacy_opt_out_marketing: boolean;
  status: string;
  created_at: string;
  updated_at: string;
}

const STATUS_VARIANTS: Record<string, 'success' | 'warning' | 'danger'> = {
  active: 'success',
  inactive: 'warning',
};

export default function PatientDetailPage() {
  const t = useTranslations();
  const params = useParams();
  const router = useRouter();
  const { profile } = useAuth();
  const { can } = usePermissions();
  const patientId = params.patientId as string;

  const [loading, setLoading] = useState(true);
  const [patient, setPatient] = useState<Patient | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [mergeModalOpen, setMergeModalOpen] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; title: string; description?: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const canEdit = can.manage('patient');
  const canMerge = can.manage('patient');

  useEffect(() => {
    if (!profile?.clinic_id || !patientId) return;
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/patients/${patientId}`);
        if (!res.ok) {
          if (res.status === 404) setNotFound(true);
          throw new Error('Failed to load patient');
        }
        const data = await res.json();
        setPatient(data);
      } catch {
        setToast({ open: true, title: t('common.error'), variant: 'error' });
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [patientId, profile, t]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      </div>
    );
  }

  if (notFound || !patient) {
    return (
      <div className="space-y-6">
        <Button variant="ghost" onClick={() => router.push('/patients')}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Patients
        </Button>
        <Card className="py-12 text-center">
          <Users className="mx-auto mb-3 h-12 w-12 text-[#64748B]" />
          <h2 className="text-lg font-semibold text-[#0F172A]">Patient not found</h2>
          <p className="mt-1 text-sm text-[#64748B]">The patient you are looking for does not exist or has been removed.</p>
          <Button className="mt-4" onClick={() => router.push('/patients')}>View All Patients</Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => router.push('/patients')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#2563EB]/10 text-sm font-bold text-[#2563EB]">
              {patient.name?.charAt(0)?.toUpperCase() ?? '?'}
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#0F172A]">{patient.name}</h1>
              <p className="text-sm text-[#64748B]">
                {patient.gender && patient.gender !== 'unspecified' ? patient.gender : ''}
                {patient.gender && patient.gender !== 'unspecified' && patient.birth_date ? ' · ' : ''}
                {patient.birth_date ? `${calculateAge(patient.birth_date)} years old` : ''}
              </p>
            </div>
            <Badge variant={STATUS_VARIANTS[patient.status] ?? 'default'} size="sm">{patient.status}</Badge>
          </div>
        </div>
        <div className="flex gap-2">
          {canEdit && (
            <Button variant="secondary" onClick={() => router.push(`/patients/${patientId}/edit`)}>
              <Edit className="mr-2 h-4 w-4" />
              Edit
            </Button>
          )}
          {canMerge && patient.status === 'active' && (
            <Button variant="secondary" onClick={() => setMergeModalOpen(true)}>
              <UserX className="mr-2 h-4 w-4" />
              Merge
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card title="Contact Information">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-[#64748B]" />
              <span className="text-sm text-[#0F172A]">{patient.phone || '—'}</span>
            </div>
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-[#64748B]" />
              <span className="text-sm text-[#0F172A]">{patient.email || '—'}</span>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#64748B]" />
              <span className="text-sm text-[#0F172A]">
                {[patient.address, patient.city, patient.country].filter(Boolean).join(', ') || '—'}
              </span>
            </div>
          </div>
        </Card>

        <Card title="Medical Information">
          <div className="space-y-3">
            <div>
              <p className="text-xs text-[#64748B]">National ID</p>
              <p className="text-sm text-[#0F172A]">{patient.national_id || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Insurance Number</p>
              <p className="text-sm text-[#0F172A]">{patient.insurance_number || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Nationality</p>
              <p className="text-sm text-[#0F172A]">{patient.nationality || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Language</p>
              <p className="text-sm text-[#0F172A]">{patient.language === 'ar' ? 'Arabic' : patient.language === 'en' ? 'English' : patient.language || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Preferred Communication</p>
              <p className="text-sm text-[#0F172A] capitalize">{patient.preferred_communication || '—'}</p>
            </div>
          </div>
        </Card>

        <Card title="Emergency Contact">
          <div className="space-y-3">
            <div>
              <p className="text-xs text-[#64748B]">Name</p>
              <p className="text-sm text-[#0F172A]">{patient.emergency_contact_name || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Phone</p>
              <p className="text-sm text-[#0F172A]">{patient.emergency_contact_phone || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Relation</p>
              <p className="text-sm text-[#0F172A] capitalize">{patient.emergency_contact_relation || '—'}</p>
            </div>
          </div>
        </Card>

        <Card title="Consents & Privacy">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-[#0F172A]">Consent for Treatment</span>
              {patient.consent_for_treatment ? (
                <span className="flex items-center gap-1 text-sm text-[#22C55E]"><Check className="h-4 w-4" /> Granted</span>
              ) : (
                <span className="flex items-center gap-1 text-sm text-[#64748B]"><X className="h-4 w-4" /> Not granted</span>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-[#0F172A]">Consent for Data Processing</span>
              {patient.consent_for_data_processing ? (
                <span className="flex items-center gap-1 text-sm text-[#22C55E]"><Check className="h-4 w-4" /> Granted</span>
              ) : (
                <span className="flex items-center gap-1 text-sm text-[#64748B]"><X className="h-4 w-4" /> Not granted</span>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-[#0F172A]">Opt-out of Marketing</span>
              {patient.privacy_opt_out_marketing ? (
                <span className="flex items-center gap-1 text-sm text-[#F59E0B]"><Shield className="h-4 w-4" /> Opted out</span>
              ) : (
                <span className="flex items-center gap-1 text-sm text-[#64748B]"><X className="h-4 w-4" /> Not opted out</span>
              )}
            </div>
          </div>
        </Card>
      </div>

      {patient.tags && patient.tags.length > 0 && (
        <Card title="Tags">
          <div className="flex flex-wrap gap-2">
            {patient.tags.map((tag, i) => (
              <Badge key={i} variant="primary" size="sm">{tag}</Badge>
            ))}
          </div>
        </Card>
      )}

      {patient.notes && (
        <Card title="Notes">
          <p className="text-sm text-[#64748B] whitespace-pre-wrap">{patient.notes}</p>
        </Card>
      )}

      <div className="flex justify-end">
        <Button variant="ghost" size="sm" className="text-[#64748B]">
          <Hash className="mr-1 h-3 w-3" />
          ID: {patient.id}
        </Button>
      </div>

      <PatientMergeModal
        open={mergeModalOpen}
        onOpenChange={setMergeModalOpen}
        sourcePatientId={patientId}
        onMerged={(targetId) => {
          setToast({ open: true, title: 'Patients merged successfully', variant: 'success' });
          setTimeout(() => router.push(`/patients/${targetId}`), 1000);
        }}
      />

      <Toast
        open={toast.open}
        onOpenChange={(open) => setToast((prev) => ({ ...prev, open }))}
        title={toast.title}
        description={toast.description}
        variant={toast.variant}
      />
    </div>
  );
}

function calculateAge(birthDate: string): number {
  const birth = new Date(birthDate);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age;
}
