'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { usePermissions } from '@/lib/permissions/usePermissions';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Toast } from '@/components/ui/Toast';
import { Skeleton, CardSkeleton } from '@/components/ui/Skeleton';
import { isValidTransition, APPOINTMENT_STATUSES, type AppointmentStatus } from '@/lib/validators/appointment';
import {
  ArrowLeft, Calendar, Clock, User, Stethoscope, Phone, Mail,
  Edit3, XCircle, RotateCcw, UserX, CheckCircle, ChevronDown,
} from 'lucide-react';

interface Doctor {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  color: string;
  specialty_id: string | null;
  license_number: string | null;
}

interface Patient {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  gender: string | null;
  birth_date: string | null;
  national_id: string | null;
  insurance_number: string | null;
  nationality: string | null;
  language: string | null;
}

interface Service {
  id: string;
  name: string;
  name_ar: string | null;
  duration_minutes: number;
  price: number;
  color: string;
}

interface StatusHistory {
  id: string;
  from_status: string | null;
  to_status: string;
  changed_by: string | null;
  reason: string | null;
  created_at: string;
}

interface Appointment {
  id: string;
  appointment_number: string;
  start_time: string;
  end_time: string;
  status: AppointmentStatus;
  notes: string | null;
  cancellation_reason: string | null;
  source: string;
  timezone: string;
  total_occupied_minutes: number;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  cancelled_by: string | null;
  cancelled_at: string | null;
  doctors: Doctor;
  patients: Patient;
  services: Service;
  status_history: StatusHistory[];
}

interface Slot {
  start_time: string;
  end_time: string;
  available: boolean;
}

const STATUS_VARIANTS: Record<string, 'default' | 'success' | 'warning' | 'danger' | 'primary' | 'purple'> = {
  draft: 'default',
  pending: 'warning',
  confirmed: 'primary',
  checked_in: 'default',
  waiting: 'warning',
  in_progress: 'primary',
  completed: 'success',
  cancelled: 'danger',
  no_show: 'danger',
  rescheduled: 'purple',
};

const STATUS_ACTIONS: { label: string; status: AppointmentStatus; icon: React.ReactNode }[] = [
  { label: 'Check In', status: 'checked_in', icon: <User className="h-4 w-4" /> },
  { label: 'Mark Waiting', status: 'waiting', icon: <Clock className="h-4 w-4" /> },
  { label: 'Start', status: 'in_progress', icon: <Stethoscope className="h-4 w-4" /> },
  { label: 'Complete', status: 'completed', icon: <CheckCircle className="h-4 w-4" /> },
  { label: 'No Show', status: 'no_show', icon: <UserX className="h-4 w-4" /> },
  { label: 'Reschedule', status: 'rescheduled', icon: <RotateCcw className="h-4 w-4" /> },
  { label: 'Cancel', status: 'cancelled', icon: <XCircle className="h-4 w-4" /> },
];

export default function AppointmentDetailPage() {
  const t = useTranslations();
  const params = useParams();
  const router = useRouter();
  const { profile } = useAuth();
  const { can } = usePermissions();
  const appointmentId = params.appointmentId as string;

  const [loading, setLoading] = useState(true);
  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [editingNotes, setEditingNotes] = useState(false);
  const [notesText, setNotesText] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [statusModal, setStatusModal] = useState<{ open: boolean; status: AppointmentStatus | null }>({ open: false, status: null });
  const [cancelReason, setCancelReason] = useState('');
  const [rescheduleModal, setRescheduleModal] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleSlots, setRescheduleSlots] = useState<Slot[]>([]);
  const [selectedRescheduleSlot, setSelectedRescheduleSlot] = useState<Slot | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; title: string; description?: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const canEdit = can.manage('appointment');
  const canViewPatient = can.view('patient');

  useEffect(() => {
    if (!profile?.clinic_id || !appointmentId) return;
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/appointments/${appointmentId}`);
        if (!res.ok) {
          if (res.status === 404) setNotFound(true);
          throw new Error('Failed to load appointment');
        }
        const data = await res.json();
        setAppointment(data);
        setNotesText(data.notes || '');
      } catch {
        setToast({ open: true, title: t('common.error'), variant: 'error' });
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [appointmentId, profile, t]);

  const handleStatusChange = async (newStatus: AppointmentStatus) => {
    if (!appointment) return;
    if (newStatus !== 'cancelled' && newStatus !== 'rescheduled') {
      await performStatusUpdate(newStatus);
    } else {
      setStatusModal({ open: true, status: newStatus });
    }
  };

  const performStatusUpdate = async (newStatus: AppointmentStatus, extra?: Record<string, unknown>) => {
    if (!appointment) return;
    try {
      const body: Record<string, unknown> = { status: newStatus, ...extra };
      const res = await fetch(`/api/appointments/${appointmentId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Failed to update status');
      }
      const updated = await res.json();
      setAppointment(updated);
      setStatusModal({ open: false, status: null });
      setCancelReason('');
      setRescheduleModal(false);
      setRescheduleSlots([]);
      setSelectedRescheduleSlot(null);
      setToast({ open: true, title: `Status changed to ${newStatus.replace('_', ' ')}`, variant: 'success' });
    } catch (err: unknown) {
      setToast({ open: true, title: 'Failed to update status', description: err instanceof Error ? err.message : undefined, variant: 'error' });
    }
  };

  const handleCancelConfirm = () => {
    if (!appointment || !cancelReason.trim()) return;
    performStatusUpdate('cancelled', { cancellation_reason: cancelReason });
  };

  const handleRescheduleConfirm = async () => {
    if (!appointment || !selectedRescheduleSlot) return;
    await performStatusUpdate('rescheduled', {
      start_time: selectedRescheduleSlot.start_time,
      end_time: selectedRescheduleSlot.end_time,
    });
  };

  const loadRescheduleSlots = async () => {
    if (!appointment || !rescheduleDate) return;
    setLoadingSlots(true);
    setSelectedRescheduleSlot(null);
    try {
      const res = await fetch(`/api/appointments/slots?doctor_id=${appointment.doctors.id}&date=${rescheduleDate}`);
      const data = await res.json();
      if (Array.isArray(data.data)) setRescheduleSlots(data.data.filter((s: Slot) => s.available));
      else setRescheduleSlots([]);
    } catch {
      setToast({ open: true, title: 'Failed to load slots', variant: 'error' });
    } finally {
      setLoadingSlots(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!appointment) return;
    setSavingNotes(true);
    try {
      const res = await fetch(`/api/appointments/${appointmentId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: notesText || null }),
      });
      if (!res.ok) throw new Error('Failed to update notes');
      setAppointment((prev) => prev ? { ...prev, notes: notesText || null } : null);
      setToast({ open: true, title: 'Notes saved', variant: 'success' });
    } catch {
      setToast({ open: true, title: 'Failed to save notes', variant: 'error' });
    } finally {
      setSavingNotes(false);
      setEditingNotes(false);
    }
  };

  const calculateAge = (birthDate: string): number => {
    const birth = new Date(birthDate);
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const monthDiff = today.getMonth() - birth.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) age--;
    return age;
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <CardSkeleton />
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      </div>
    );
  }

  if (notFound || !appointment) {
    return (
      <div className="space-y-6">
        <Button variant="ghost" onClick={() => router.push('/appointments')}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Appointments
        </Button>
        <Card className="py-12 text-center">
          <Calendar className="mx-auto mb-3 h-12 w-12 text-[#64748B]" />
          <h2 className="text-lg font-semibold text-[#0F172A]">Appointment not found</h2>
          <p className="mt-1 text-sm text-[#64748B]">The appointment you are looking for does not exist or has been removed.</p>
          <Button className="mt-4" onClick={() => router.push('/appointments')}>View All Appointments</Button>
        </Card>
      </div>
    );
  }

  const startTime = new Date(appointment.start_time);
  const endTime = new Date(appointment.end_time);
  const validTransitions = APPOINTMENT_STATUSES.filter((s) => isValidTransition(appointment.status, s));
  const dateStr = startTime.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const timeStr = `${startTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })} - ${endTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => router.push('/appointments')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-[#0F172A]">{appointment.appointment_number}</h1>
              <Badge variant={STATUS_VARIANTS[appointment.status] ?? 'default'} size="md">{appointment.status.replace('_', ' ')}</Badge>
            </div>
            <p className="text-sm text-[#64748B]">Created {new Date(appointment.created_at).toLocaleDateString()}</p>
          </div>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            {STATUS_ACTIONS.filter((a) => validTransitions.includes(a.status)).map((action) => (
              <Button
                key={action.status}
                variant={action.status === 'cancelled' ? 'danger' : action.status === 'completed' ? 'success' : 'secondary'}
                size="sm"
                onClick={() => handleStatusChange(action.status)}
              >
                {action.icon}
                <span className="ml-1.5">{action.label}</span>
              </Button>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <Card title="Patient">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#2563EB]/10 text-sm font-bold text-[#2563EB]">
                {appointment.patients.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="text-sm font-medium text-[#0F172A]">{appointment.patients.name}</p>
                {appointment.patients.gender && appointment.patients.birth_date && (
                  <p className="text-xs text-[#64748B]">{appointment.patients.gender} · {calculateAge(appointment.patients.birth_date)} yrs</p>
                )}
              </div>
            </div>
            <div className="space-y-1.5 text-sm">
              {appointment.patients.phone && (
                <div className="flex items-center gap-2 text-[#64748B]">
                  <Phone className="h-3.5 w-3.5" />
                  <span>{appointment.patients.phone}</span>
                </div>
              )}
              {appointment.patients.email && (
                <div className="flex items-center gap-2 text-[#64748B]">
                  <Mail className="h-3.5 w-3.5" />
                  <span>{appointment.patients.email}</span>
                </div>
              )}
            </div>
            {canViewPatient && (
              <Button variant="ghost" size="sm" onClick={() => router.push(`/patients/${appointment.patients.id}`)}>
                <User className="mr-1.5 h-3.5 w-3.5" />
                View Profile
              </Button>
            )}
          </div>
        </Card>

        <Card title="Doctor">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold text-white"
                style={{ backgroundColor: appointment.doctors.color || '#2563EB' }}
              >
                {appointment.doctors.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="text-sm font-medium text-[#0F172A]">{appointment.doctors.name}</p>
              </div>
            </div>
            {appointment.doctors.email && (
              <div className="flex items-center gap-2 text-sm text-[#64748B]">
                <Mail className="h-3.5 w-3.5" />
                <span>{appointment.doctors.email}</span>
              </div>
            )}
            {appointment.doctors.phone && (
              <div className="flex items-center gap-2 text-sm text-[#64748B]">
                <Phone className="h-3.5 w-3.5" />
                <span>{appointment.doctors.phone}</span>
              </div>
            )}
          </div>
        </Card>

        <Card title="Service">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg" style={{ backgroundColor: appointment.services.color + '20' }}>
              <div className="h-3 w-3 rounded-full" style={{ backgroundColor: appointment.services.color }} />
            </div>
            <div>
              <p className="text-sm font-medium text-[#0F172A]">{appointment.services.name}</p>
              <p className="text-xs text-[#64748B]">{appointment.services.duration_minutes} min | ${appointment.services.price}</p>
            </div>
          </div>
        </Card>
      </div>

      <Card title="Time">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Calendar className="h-5 w-5 text-[#2563EB]" />
            <div>
              <p className="text-sm font-medium text-[#0F172A]">{dateStr}</p>
              <div className="flex items-center gap-2 text-sm text-[#64748B]">
                <Clock className="h-3.5 w-3.5" />
                <span>{timeStr}</span>
              </div>
            </div>
          </div>
          <div className="text-sm text-[#64748B]">
            Duration: <span className="font-medium text-[#0F172A]">{appointment.total_occupied_minutes} min</span>
            <span className="ml-2">({appointment.timezone || 'UTC'})</span>
          </div>
        </div>
      </Card>

      <Card title="Notes">
        {editingNotes ? (
          <div className="space-y-3">
            <textarea
              value={notesText}
              onChange={(e) => setNotesText(e.target.value)}
              rows={4}
              maxLength={2000}
              className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
              placeholder="Add notes about this appointment..."
            />
            <div className="flex gap-2">
              <Button size="sm" loading={savingNotes} onClick={handleSaveNotes}>Save</Button>
              <Button variant="secondary" size="sm" onClick={() => { setEditingNotes(false); setNotesText(appointment.notes || ''); }}>Cancel</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-sm text-[#64748B] whitespace-pre-wrap">{appointment.notes || 'No notes added.'}</p>
            {canEdit && (
              <Button variant="ghost" size="sm" onClick={() => setEditingNotes(true)}>
                <Edit3 className="mr-1.5 h-3.5 w-3.5" />
                Edit Notes
              </Button>
            )}
          </div>
        )}
      </Card>

      <Card title="Status History">
        {appointment.status_history.length === 0 ? (
          <p className="text-sm text-[#64748B]">No status changes recorded.</p>
        ) : (
          <div className="space-y-2">
            {appointment.status_history.map((h) => (
              <div key={h.id} className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] p-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F1F5F9]">
                  <ChevronDown className="h-4 w-4 text-[#64748B]" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <Badge variant={STATUS_VARIANTS[h.from_status || ''] ?? 'default'} size="sm">{h.from_status || '—'}</Badge>
                    <span className="text-[#64748B]">→</span>
                    <Badge variant={STATUS_VARIANTS[h.to_status] ?? 'default'} size="sm">{h.to_status}</Badge>
                  </div>
                  {h.reason && <p className="mt-1 text-xs text-[#64748B]">{h.reason}</p>}
                </div>
                <span className="text-xs text-[#64748B]">{new Date(h.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={statusModal.open && statusModal.status === 'cancelled'}
        onOpenChange={(open) => { if (!open) setStatusModal((prev) => ({ ...prev, open: false })); }}
        title="Cancel Appointment"
        description="Provide a reason for cancelling this appointment."
      >
        <div className="space-y-4">
          <textarea
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="Reason for cancellation (required)..."
            className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          />
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setStatusModal({ open: false, status: null })}>Keep</Button>
            <Button variant="danger" disabled={!cancelReason.trim()} onClick={handleCancelConfirm}>Cancel Appointment</Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={rescheduleModal}
        onOpenChange={(open) => { if (!open) { setRescheduleModal(false); setRescheduleSlots([]); setSelectedRescheduleSlot(null); }}}
        title="Reschedule Appointment"
        description="Select a new date and time for this appointment."
      >
        <div className="space-y-4">
          <input
            type="date"
            value={rescheduleDate}
            min={new Date().toISOString().split('T')[0]}
            onChange={(e) => setRescheduleDate(e.target.value)}
            className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          />
          <Button variant="secondary" size="sm" disabled={!rescheduleDate} loading={loadingSlots} onClick={loadRescheduleSlots}>
            Check Availability
          </Button>
          {rescheduleSlots.length > 0 && (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {rescheduleSlots.map((slot, i) => {
                const st = new Date(slot.start_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
                const et = new Date(slot.end_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
                return (
                  <button
                    key={i}
                    onClick={() => setSelectedRescheduleSlot(slot)}
                    className={`rounded-xl border p-2 text-center text-sm transition-colors ${
                      selectedRescheduleSlot?.start_time === slot.start_time
                        ? 'border-[#2563EB] bg-[#2563EB] text-white'
                        : 'border-[#E2E8F0] hover:border-[#2563EB]'
                    }`}
                  >
                    {st}<br /><span className="text-xs opacity-75">{et}</span>
                  </button>
                );
              })}
            </div>
          )}
          {!loadingSlots && rescheduleDate && rescheduleSlots.length === 0 && (
            <p className="text-sm text-[#64748B]">No available slots for this date.</p>
          )}
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => { setRescheduleModal(false); setRescheduleSlots([]); setSelectedRescheduleSlot(null); }}>Cancel</Button>
            <Button disabled={!selectedRescheduleSlot} onClick={handleRescheduleConfirm}>Reschedule</Button>
          </div>
        </div>
      </Modal>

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
