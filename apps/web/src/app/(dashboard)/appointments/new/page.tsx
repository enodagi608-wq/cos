'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { usePermissions } from '@/lib/permissions/usePermissions';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { Toast } from '@/components/ui/Toast';
import { Skeleton } from '@/components/ui/Skeleton';
import { PatientAvatar } from '@/components/ui/PatientAvatar';
import { Calendar, Clock, User, Stethoscope, Scissors, ChevronLeft, ChevronRight, Check, Search } from 'lucide-react';

interface Patient {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  gender: string | null;
}

interface Service {
  id: string;
  name: string;
  name_ar: string | null;
  duration_minutes: number;
  price: number;
  color: string;
}

interface Doctor {
  id: string;
  name: string;
  color: string;
}

interface Slot {
  start_time: string;
  end_time: string;
  available: boolean;
}

interface SlotsResponse {
  data: Slot[];
  date: string;
  doctor_id: string;
}

const STEPS = ['Patient', 'Service', 'Doctor', 'Date & Time', 'Confirm'] as const;

export default function NewAppointmentPage() {
  const router = useRouter();
  const { profile } = useAuth();
  const { can } = usePermissions();

  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; title: string; description?: string; variant?: 'success' | 'error' }>({ open: false, title: '' });
  const [newPatientModal, setNewPatientModal] = useState(false);

  const [services, setServices] = useState<Service[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);

  const [patientSearch, setPatientSearch] = useState('');
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [selectedDoctor, setSelectedDoctor] = useState<Doctor | null>(null);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [notes, setNotes] = useState('');
  const [prefilledServiceId, setPrefilledServiceId] = useState<string | null>(null);
  const [suggestedDuration, setSuggestedDuration] = useState<number | null>(null);
  const [patientResults, setPatientResults] = useState<Patient[]>([]);
  const [searchingPatients, setSearchingPatients] = useState(false);

  const [newPatientForm, setNewPatientForm] = useState({ name: '', phone: '', email: '' });
  const [newPatientSaving, setNewPatientSaving] = useState(false);

  const canCreate = can.manage('appointment') || can.create('patient');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const svcParam = params.get('serviceId');
    const durParam = Number(params.get('duration'));
    const notesParam = params.get('notes');
    const urgencyParam = params.get('urgency');

    if (svcParam) setPrefilledServiceId(svcParam);
    if (Number.isFinite(durParam) && durParam >= 5 && durParam <= 180) {
      setSuggestedDuration(Math.round(durParam));
    }
    if (notesParam || urgencyParam) {
      const prefix = urgencyParam ? `[Triage: ${urgencyParam.toUpperCase()}] ` : '';
      setNotes(`${prefix}${notesParam ?? ''}`.trim());
    }
  }, []);

  useEffect(() => {
    if (!profile?.clinic_id) return;
    fetch('/api/services?page_size=500')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.data)) {
          setServices(d.data);
          if (prefilledServiceId) {
            const matched = (d.data as Service[]).find((s) => s.id === prefilledServiceId);
            if (matched) setSelectedService(matched);
          }
        }
      })
      .catch(() => {});
    fetch('/api/doctors?page_size=500')
      .then((r) => r.json())
      .then((d) => { if (Array.isArray(d.data)) setDoctors(d.data); })
      .catch(() => {});
  }, [profile, prefilledServiceId]);

  const searchPatients = async (q: string) => {
    if (!q || q.length < 2) { setPatientResults([]); return; }
    setSearchingPatients(true);
    try {
      const res = await fetch(`/api/patients?q=${encodeURIComponent(q)}&page_size=10`);
      const data = await res.json();
      if (Array.isArray(data.data)) setPatientResults(data.data);
    } catch {
      setToast({ open: true, title: 'Failed to search patients', variant: 'error' });
    } finally {
      setSearchingPatients(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => searchPatients(patientSearch), 300);
    return () => clearTimeout(timer);
  }, [patientSearch]);

  useEffect(() => {
    if (!selectedDoctor || !selectedDate) return;
    setLoadingSlots(true);
    setSelectedSlot(null);
    fetch(`/api/appointments/slots?doctor_id=${selectedDoctor.id}&date=${selectedDate}`)
      .then((r) => r.json())
      .then((data: SlotsResponse) => {
        if (Array.isArray(data.data)) setSlots(data.data.filter((s) => s.available));
        else setSlots([]);
      })
      .catch(() => setToast({ open: true, title: 'Failed to load slots', variant: 'error' }))
      .finally(() => setLoadingSlots(false));
  }, [selectedDoctor, selectedDate]);

  const canProceed = () => {
    switch (step) {
      case 0: return !!selectedPatient;
      case 1: return !!selectedService;
      case 2: return !!selectedDoctor;
      case 3: return !!selectedSlot;
      case 4: return true;
      default: return false;
    }
  };

  const handleCreatePatient = async () => {
    if (!newPatientForm.name) return;
    setNewPatientSaving(true);
    try {
      const res = await fetch('/api/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newPatientForm.name, phone: newPatientForm.phone || null, email: newPatientForm.email || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setSelectedPatient(data);
      setNewPatientModal(false);
      setNewPatientForm({ name: '', phone: '', email: '' });
      setToast({ open: true, title: 'Patient created', variant: 'success' });
    } catch {
      setToast({ open: true, title: 'Failed to create patient', variant: 'error' });
    } finally {
      setNewPatientSaving(false);
    }
  };

  const effectiveDurationMinutes = suggestedDuration ?? selectedService?.duration_minutes ?? 30;

  const handleSubmit = async () => {
    if (!selectedPatient || !selectedService || !selectedSlot) return;
    setSaving(true);
    try {
      const startMs = new Date(selectedSlot.start_time).getTime();
      const endIso = suggestedDuration
        ? new Date(startMs + suggestedDuration * 60_000).toISOString()
        : selectedSlot.end_time;

      const res = await fetch('/api/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patient_id: selectedPatient.id,
          doctor_id: selectedDoctor!.id,
          service_id: selectedService.id,
          start_time: selectedSlot.start_time,
          end_time: endIso,
          notes,
          source: 'reception',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to create appointment');
      setToast({ open: true, title: 'Appointment created', variant: 'success' });
      setTimeout(() => router.push(`/appointments/${data.id}`), 500);
    } catch {
      setToast({ open: true, title: 'Failed to create appointment', variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (!canCreate) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">New Appointment</h1>
        <Card className="py-8 text-center">
          <Calendar className="mx-auto mb-3 h-10 w-10 text-slate-400 dark:text-slate-500" />
          <p className="text-sm text-slate-500 dark:text-slate-400">You do not have permission to create appointments.</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">New Appointment</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Schedule a new appointment for a patient</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {STEPS.map((label, i) => (
          <div key={label} className="flex items-center gap-2">
            <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-medium tabular-nums ${
              i < step
                ? 'bg-emerald-500 text-white'
                : i === step
                  ? 'bg-[#0E7A8B] text-white'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
            }`}>
              {i < step ? <Check className="h-4 w-4" /> : i + 1}
            </div>
            <span className={`text-sm font-medium ${i === step ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}>{label}</span>
            {i < STEPS.length - 1 && <div className="mx-1 hidden h-px w-6 bg-slate-200 dark:bg-slate-700 sm:block" />}
          </div>
        ))}
      </div>

      <Card>
        {step === 0 && (
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Select Patient</h3>
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                type="text"
                placeholder="Search patients by name, phone, or email..."
                value={patientSearch}
                onChange={(e) => setPatientSearch(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white ps-10 pe-3 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus-visible:ring-[#3FA7B6]"
              />
            </div>
            {searchingPatients && (
              <div className="space-y-2">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            )}
            {patientResults.length > 0 && (
              <div className="space-y-2">
                {patientResults.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => { setSelectedPatient(p); setPatientSearch(''); setPatientResults([]); }}
                    className={`flex w-full items-center gap-3 rounded-xl border p-3 text-start transition-colors ${
                      selectedPatient?.id === p.id
                        ? 'border-[#0E7A8B] bg-[#0E7A8B]/5 dark:border-[#3FA7B6] dark:bg-[#0E7A8B]/15'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <PatientAvatar name={p.name} seed={p.id} size="sm" shape="circle" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{p.name}</p>
                      <p className="truncate text-xs text-slate-500 tabular-nums dark:text-slate-400">{p.phone || p.email || 'No contact'}</p>
                    </div>
                    {selectedPatient?.id === p.id && <Check className="h-5 w-5 shrink-0 text-[#0E7A8B] dark:text-[#3FA7B6]" />}
                  </button>
                ))}
              </div>
            )}
            {selectedPatient && patientSearch === '' && (
              <div className="flex items-center gap-3 rounded-xl border border-[#0E7A8B] bg-[#0E7A8B]/5 p-3 dark:border-[#3FA7B6] dark:bg-[#0E7A8B]/15">
                <PatientAvatar name={selectedPatient.name} seed={selectedPatient.id} size="sm" shape="circle" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{selectedPatient.name}</p>
                  <p className="truncate text-xs text-slate-500 tabular-nums dark:text-slate-400">{selectedPatient.phone || selectedPatient.email || 'No contact'}</p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setSelectedPatient(null)}>Change</Button>
              </div>
            )}
            <Button variant="secondary" onClick={() => setNewPatientModal(true)}>
              <User className="me-2 h-4 w-4" />
              Create New Patient
            </Button>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Select Service</h3>
            {services.length === 0 ? (
              <Skeleton className="h-20 w-full" />
            ) : (
              <div className="space-y-2">
                {services.map((svc) => (
                  <button
                    key={svc.id}
                    onClick={() => setSelectedService(svc)}
                    className={`flex w-full items-center gap-3 rounded-xl border p-3 text-start transition-colors ${
                      selectedService?.id === svc.id
                        ? 'border-[#0E7A8B] bg-[#0E7A8B]/5 dark:border-[#3FA7B6] dark:bg-[#0E7A8B]/15'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: (svc.color || '#0E7A8B') + '20' }}>
                      <div className="h-3 w-3 rounded-full" style={{ backgroundColor: svc.color || '#0E7A8B' }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{svc.name}</p>
                      <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">{svc.duration_minutes} min | ${svc.price}</p>
                    </div>
                    {selectedService?.id === svc.id && <Check className="h-5 w-5 shrink-0 text-[#0E7A8B] dark:text-[#3FA7B6]" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Select Doctor</h3>
            {doctors.length === 0 ? (
              <Skeleton className="h-20 w-full" />
            ) : (
              <div className="space-y-2">
                {doctors.map((doc) => (
                  <button
                    key={doc.id}
                    onClick={() => setSelectedDoctor(doc)}
                    className={`flex w-full items-center gap-3 rounded-xl border p-3 text-start transition-colors ${
                      selectedDoctor?.id === doc.id
                        ? 'border-[#0E7A8B] bg-[#0E7A8B]/5 dark:border-[#3FA7B6] dark:bg-[#0E7A8B]/15'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                      style={{ backgroundColor: doc.color || '#0E7A8B' }}
                    >
                      {doc.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{doc.name}</p>
                    </div>
                    {selectedDoctor?.id === doc.id && <Check className="h-5 w-5 shrink-0 text-[#0E7A8B] dark:text-[#3FA7B6]" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Select Date & Time</h3>
            <input
              type="date"
              value={selectedDate}
              min={new Date().toISOString().split('T')[0]}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus-visible:ring-[#3FA7B6]"
            />
            {loadingSlots ? (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                {Array.from({ length: 10 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 rounded-xl" />
                ))}
              </div>
            ) : slots.length === 0 ? (
              <div className="rounded-xl border border-slate-200 p-6 text-center dark:border-slate-800">
                <Clock className="mx-auto mb-2 h-8 w-8 text-slate-400 dark:text-slate-500" />
                <p className="text-sm text-slate-500 dark:text-slate-400">No available slots for this date.</p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                {slots.map((slot, i) => {
                  const startTime = new Date(slot.start_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
                  const endTime = new Date(slot.end_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
                  return (
                    <button
                      key={i}
                      onClick={() => setSelectedSlot(slot)}
                      className={`rounded-xl border p-2 text-center text-sm tabular-nums transition-colors ${
                        selectedSlot?.start_time === slot.start_time
                          ? 'border-[#0E7A8B] bg-[#0E7A8B] text-white'
                          : 'border-slate-200 text-slate-900 hover:border-[#0E7A8B] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:border-[#3FA7B6] dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="font-medium">{startTime}</span>
                      <span className="block text-xs opacity-75">{endTime}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Confirm Appointment</h3>
            <div className="space-y-3">
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <User className="h-5 w-5 shrink-0 text-slate-400 dark:text-slate-500" />
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Patient</p>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{selectedPatient?.name}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <Scissors className="h-5 w-5 shrink-0 text-slate-400 dark:text-slate-500" />
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Service</p>
                  <p className="text-sm font-medium text-slate-900 tabular-nums dark:text-white">{selectedService?.name} ({effectiveDurationMinutes} min)</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <Stethoscope className="h-5 w-5 shrink-0 text-slate-400 dark:text-slate-500" />
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Doctor</p>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{selectedDoctor?.name}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <Calendar className="h-5 w-5 shrink-0 text-slate-400 dark:text-slate-500" />
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Date & Time</p>
                  <p className="text-sm font-medium text-slate-900 tabular-nums dark:text-white">
                    {selectedDate} · {selectedSlot ? new Date(selectedSlot.start_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }) : ''} - {selectedSlot ? new Date(new Date(selectedSlot.start_time).getTime() + effectiveDurationMinutes * 60_000).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }) : ''}
                  </p>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-900 dark:text-slate-100">Notes (optional)</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  maxLength={2000}
                  placeholder="Any additional notes for this appointment..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus-visible:ring-[#3FA7B6]"
                />
              </div>
            </div>
          </div>
        )}
      </Card>

      <div className="flex justify-between">
        <Button
          variant="secondary"
          onClick={() => { if (step === 0) router.back(); else setStep((s) => s - 1); }}
        >
          <ChevronLeft className="rtl-flip me-2 h-4 w-4" />
          {step === 0 ? 'Cancel' : 'Back'}
        </Button>
        {step < STEPS.length - 1 ? (
          <Button disabled={!canProceed()} onClick={() => setStep((s) => s + 1)}>
            Next
            <ChevronRight className="rtl-flip ms-2 h-4 w-4" />
          </Button>
        ) : (
          <Button disabled={!canProceed()} loading={saving} onClick={handleSubmit}>
            <Check className="me-2 h-4 w-4" />
            Book Appointment
          </Button>
        )}
      </div>

      <Modal
        open={newPatientModal}
        onOpenChange={setNewPatientModal}
        title="Create New Patient"
        description="Enter the patient's basic information to create a quick profile."
      >
        <div className="space-y-4">
          <Input
            label="Full Name"
            value={newPatientForm.name}
            onChange={(e) => setNewPatientForm((p) => ({ ...p, name: e.target.value }))}
            required
          />
          <Input
            label="Phone"
            type="tel"
            value={newPatientForm.phone}
            onChange={(e) => setNewPatientForm((p) => ({ ...p, phone: e.target.value }))}
          />
          <Input
            label="Email"
            type="email"
            value={newPatientForm.email}
            onChange={(e) => setNewPatientForm((p) => ({ ...p, email: e.target.value }))}
          />
          <div className="flex justify-end gap-3">
            <Button variant="secondary" type="button" onClick={() => setNewPatientModal(false)}>Cancel</Button>
            <Button loading={newPatientSaving} disabled={!newPatientForm.name} onClick={handleCreatePatient}>Create</Button>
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
