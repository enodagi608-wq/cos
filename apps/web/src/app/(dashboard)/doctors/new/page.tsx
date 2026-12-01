'use client';

import { useState, useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { usePermissions } from '@/lib/permissions/usePermissions';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Toast } from '@/components/ui/Toast';
import { Skeleton } from '@/components/ui/Skeleton';
import { doctorSchema, type DoctorInput } from '@/lib/validators/doctor';
import { Upload, Stethoscope, Plus, Trash2 } from 'lucide-react';

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

interface DayHours {
  day_of_week: number;
  start_time: string;
  end_time: string;
  is_active: boolean;
}

interface BreakSlot {
  day_of_week: number;
  start_time: string;
  end_time: string;
  reason: string;
}

interface ServiceAssignment {
  service_id: string;
  name: string;
  duration_minutes?: number;
  price?: number;
}

const defaultHours: DayHours[] = DAY_NAMES.map((_, i) => ({
  day_of_week: i,
  start_time: '09:00',
  end_time: '17:00',
  is_active: i === 0 || i === 6 ? false : true,
}));

export default function NewDoctorPage() {
  const t = useTranslations();
  const router = useRouter();
  const { profile } = useAuth();
  const { can } = usePermissions();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loadingServices, setLoadingServices] = useState(true);
  const [toast, setToast] = useState<{ open: boolean; title: string; description?: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const [form, setForm] = useState<DoctorInput>({
    name: '',
    email: '',
    phone: '',
    license_number: '',
    specialty_id: null,
    biography: '',
    color: '#0E7A8B',
    max_daily_appointments: 30,
    before_buffer_minutes: 5,
    after_buffer_minutes: 5,
    booking_visibility: 'visible',
    online_booking_enabled: true,
    status: 'active',
    notes: '',
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [workingHours, setWorkingHours] = useState<DayHours[]>(defaultHours);
  const [breaks, setBreaks] = useState<BreakSlot[]>([]);
  const [assignedServices, setAssignedServices] = useState<ServiceAssignment[]>([]);
  const [availableServices, setAvailableServices] = useState<Array<{ id: string; name: string; duration_minutes: number; price: number }>>([]);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);

  const canCreate = can.manage('doctor');

  useEffect(() => {
    if (!profile?.clinic_id) return;
    const loadServices = async () => {
      try {
        const res = await fetch(`/api/services?page_size=500`);
        const data = await res.json();
        if (Array.isArray(data.data)) setAvailableServices(data.data);
      } catch {
        setToast({ open: true, title: t('common.error'), description: 'Failed to load services', variant: 'error' });
      } finally {
        setLoadingServices(false);
      }
    };
    loadServices();
  }, [profile, t]);

  if (!canCreate) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Add Doctor</h1>
        <Card className="py-8 text-center">
          <Stethoscope className="mx-auto mb-3 h-10 w-10 text-slate-400 dark:text-slate-500" />
          <p className="text-sm text-slate-500 dark:text-slate-400">You do not have permission to add doctors.</p>
        </Card>
      </div>
    );
  }

  const validateField = (field: keyof DoctorInput, value: string | number | boolean | null) => {
    const result = doctorSchema.safeParse({ ...form, [field]: value });
    if (!result.success) {
      const fieldError = result.error.errors.find((e) => e.path[0] === field);
      if (fieldError) {
        setErrors((prev) => ({ ...prev, [field]: fieldError.message }));
        return;
      }
    }
    setErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleChange = (field: keyof DoctorInput, value: string | number | boolean | null) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    validateField(field, value);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile?.clinic_id) return;

    if (!['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type)) {
      setToast({ open: true, title: t('common.error'), description: 'Invalid file type. Use JPEG, PNG, GIF, or WebP.', variant: 'error' });
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setToast({ open: true, title: t('common.error'), description: 'File size must not exceed 2MB', variant: 'error' });
      return;
    }

    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch(`/api/upload?bucket=doctor-photos`, { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setPhotoUrl(data.url);
    } catch {
      setToast({ open: true, title: t('common.error'), description: 'Failed to upload photo', variant: 'error' });
    } finally {
      setUploading(false);
    }
  };

  const updateWorkingHour = (dayOfWeek: number, field: keyof DayHours, value: boolean | string) => {
    setWorkingHours((prev) => prev.map((d) => (d.day_of_week === dayOfWeek ? { ...d, [field]: value } : d)));
  };

  const addBreak = () => {
    setBreaks((prev) => [...prev, { day_of_week: 1, start_time: '12:00', end_time: '13:00', reason: '' }]);
  };

  const updateBreak = (index: number, field: keyof BreakSlot, value: string | number) => {
    setBreaks((prev) => prev.map((b, i) => (i === index ? { ...b, [field]: value } : b)));
  };

  const removeBreak = (index: number) => {
    setBreaks((prev) => prev.filter((_, i) => i !== index));
  };

  const toggleService = (service: { id: string; name: string; duration_minutes: number; price: number }) => {
    setAssignedServices((prev) => {
      const exists = prev.find((s) => s.service_id === service.id);
      if (exists) return prev.filter((s) => s.service_id !== service.id);
      return [...prev, { service_id: service.id, name: service.name, duration_minutes: service.duration_minutes, price: service.price }];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const parsed = doctorSchema.safeParse(form);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.errors) {
        fieldErrors[issue.path[0] as string] = issue.message;
      }
      setErrors(fieldErrors);
      setToast({ open: true, title: 'Validation failed', variant: 'error' });
      return;
    }

    const activeDays = workingHours.filter((d) => d.is_active);
    if (activeDays.length === 0) {
      setToast({ open: true, title: 'Validation failed', description: 'At least one working day must be active', variant: 'error' });
      return;
    }

    setSaving(true);
    try {
      const createRes = await fetch('/api/doctors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...parsed.data, photo_url: photoUrl }),
      });
      const doctor = await createRes.json();
      if (!createRes.ok) throw new Error(doctor.message);

      const doctorId = doctor.id;

      await fetch(`/api/doctors/${doctorId}/working-hours`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workingHours: workingHours.filter((d) => d.is_active) }),
      });

      if (breaks.length > 0) {
        await fetch(`/api/doctors/${doctorId}/breaks`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ breaks }),
        });
      }

      for (const svc of assignedServices) {
        await fetch(`/api/doctors/${doctorId}/services`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ service_id: svc.service_id, duration_minutes: svc.duration_minutes, price: svc.price }),
        });
      }

      setToast({ open: true, title: 'Doctor created successfully', variant: 'success' });
      setTimeout(() => router.push('/doctors'), 500);
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Add Doctor</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Create a new doctor profile with schedule and services</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card title="Basic Information">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-6">
              <div className="relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                {photoUrl ? (
                  <img src={photoUrl} alt="Doctor photo" className="h-full w-full object-cover" />
                ) : (
                  <Stethoscope className="h-8 w-8 text-slate-400 dark:text-slate-500" />
                )}
              </div>
              <div>
                <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileSelect} />
                <Button variant="secondary" type="button" loading={uploading} onClick={() => fileInputRef.current?.click()}>
                  <Upload className="me-2 h-4 w-4" />
                  Upload Photo
                </Button>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">JPEG, PNG, GIF, WebP. Max 2MB.</p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <Input label="Full Name" value={form.name} onChange={(e) => handleChange('name', e.target.value)} error={errors.name} required />
              <Input label="Email" type="email" value={form.email ?? ''} onChange={(e) => handleChange('email', e.target.value)} error={errors.email} />
              <Input label="Phone" type="tel" value={form.phone ?? ''} onChange={(e) => handleChange('phone', e.target.value)} error={errors.phone} />
              <Input label="License Number" value={form.license_number ?? ''} onChange={(e) => handleChange('license_number', e.target.value)} error={errors.license_number} />
              <Input label="Color" type="color" value={form.color} onChange={(e) => handleChange('color', e.target.value)} className="h-10 w-full" />
              <Input label="Specialty ID" value={form.specialty_id ?? ''} onChange={(e) => handleChange('specialty_id', e.target.value || null)} error={errors.specialty_id} placeholder="UUID or leave blank" />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-900 dark:text-slate-100">Biography</label>
              <textarea
                value={form.biography ?? ''}
                onChange={(e) => handleChange('biography', e.target.value)}
                rows={3}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus-visible:ring-[#3FA7B6]"
              />
              {errors.biography && <p className="text-sm text-red-500">{errors.biography}</p>}
            </div>
          </div>
        </Card>

        <Card title="Schedule Settings">
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <Input label="Max Daily Appointments" type="number" value={form.max_daily_appointments} onChange={(e) => handleChange('max_daily_appointments', parseInt(e.target.value, 10) || 30)} error={errors.max_daily_appointments} />
              <Input label="Before Buffer (min)" type="number" value={form.before_buffer_minutes} onChange={(e) => handleChange('before_buffer_minutes', parseInt(e.target.value, 10) || 0)} error={errors.before_buffer_minutes} />
              <Input label="After Buffer (min)" type="number" value={form.after_buffer_minutes} onChange={(e) => handleChange('after_buffer_minutes', parseInt(e.target.value, 10) || 0)} error={errors.after_buffer_minutes} />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-900 dark:text-slate-100">Booking Visibility</label>
              <select
                value={form.booking_visibility}
                onChange={(e) => handleChange('booking_visibility', e.target.value)}
                className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus-visible:ring-[#3FA7B6]"
              >
                <option value="visible">Visible</option>
                <option value="hidden">Hidden</option>
                <option value="by_invitation">By Invitation</option>
              </select>
            </div>

            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={form.online_booking_enabled}
                onChange={(e) => handleChange('online_booking_enabled', e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#0E7A8B] accent-[#0E7A8B] dark:border-slate-600"
              />
              <span className="text-sm text-slate-900 dark:text-slate-100">Enable online booking</span>
            </label>
          </div>
        </Card>

        <Card title="Working Hours">
          <div className="space-y-3">
            {workingHours.map((day) => (
              <div key={day.day_of_week} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={day.is_active}
                    onChange={(e) => updateWorkingHour(day.day_of_week, 'is_active', e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#0E7A8B] accent-[#0E7A8B] dark:border-slate-600"
                  />
                  <span className="w-28 text-sm font-medium text-slate-900 dark:text-slate-100">
                    {(DAY_NAMES[day.day_of_week] ?? '').charAt(0).toUpperCase() + (DAY_NAMES[day.day_of_week] ?? '').slice(1)}
                  </span>
                </label>
                {day.is_active && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="time"
                      value={day.start_time}
                      onChange={(e) => updateWorkingHour(day.day_of_week, 'start_time', e.target.value)}
                      className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus-visible:ring-[#3FA7B6]"
                    />
                    <span className="text-slate-400 dark:text-slate-500">—</span>
                    <input
                      type="time"
                      value={day.end_time}
                      onChange={(e) => updateWorkingHour(day.day_of_week, 'end_time', e.target.value)}
                      className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus-visible:ring-[#3FA7B6]"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>

        <Card title="Break Slots">
          {breaks.length > 0 && (
            <div className="mb-4 space-y-2">
              {breaks.map((b, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <select
                    value={b.day_of_week}
                    onChange={(e) => updateBreak(i, 'day_of_week', parseInt(e.target.value, 10))}
                    className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus-visible:ring-[#3FA7B6]"
                  >
                    {DAY_NAMES.map((name, di) => (
                      <option key={di} value={di}>{name.charAt(0).toUpperCase() + name.slice(1)}</option>
                    ))}
                  </select>
                  <input
                    type="time"
                    value={b.start_time}
                    onChange={(e) => updateBreak(i, 'start_time', e.target.value)}
                    className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <span className="text-slate-400 dark:text-slate-500">—</span>
                  <input
                    type="time"
                    value={b.end_time}
                    onChange={(e) => updateBreak(i, 'end_time', e.target.value)}
                    className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <input
                    type="text"
                    value={b.reason}
                    onChange={(e) => updateBreak(i, 'reason', e.target.value)}
                    placeholder="Reason (optional)"
                    className="h-9 min-w-[140px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus-visible:ring-[#3FA7B6]"
                  />
                  <Button variant="ghost" size="icon" type="button" onClick={() => removeBreak(i)}>
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                </div>
              ))}
            </div>
          )}
          <Button variant="secondary" type="button" onClick={addBreak}>
            <Plus className="me-2 h-4 w-4" />
            Add Break Slot
          </Button>
        </Card>

        <Card title="Service Assignments">
          {loadingServices ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : availableServices.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">No services available. Create services first.</p>
          ) : (
            <div className="space-y-2">
              {availableServices.map((svc) => {
                const selected = assignedServices.find((s) => s.service_id === svc.id);
                return (
                  <label
                    key={svc.id}
                    className={`flex cursor-pointer flex-wrap items-center gap-3 rounded-xl border p-3 transition-colors ${
                      selected
                        ? 'border-[#0E7A8B] bg-[#0E7A8B]/5 dark:border-[#3FA7B6] dark:bg-[#0E7A8B]/15'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={!!selected}
                      onChange={() => toggleService(svc)}
                      className="h-4 w-4 rounded border-slate-300 text-[#0E7A8B] accent-[#0E7A8B] dark:border-slate-600"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{svc.name}</p>
                      <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">{svc.duration_minutes} min | ${svc.price}</p>
                    </div>
                    {selected && (
                      <div className="flex gap-2">
                        <input
                          type="number"
                          placeholder="Duration"
                          value={selected.duration_minutes ?? ''}
                          onChange={(e) => setAssignedServices((prev) => prev.map((s) => s.service_id === svc.id ? { ...s, duration_minutes: parseInt(e.target.value, 10) || undefined } : s))}
                          className="h-8 w-20 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-900 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus-visible:ring-[#3FA7B6]"
                        />
                        <input
                          type="number"
                          placeholder="Price"
                          value={selected.price ?? ''}
                          onChange={(e) => setAssignedServices((prev) => prev.map((s) => s.service_id === svc.id ? { ...s, price: parseFloat(e.target.value) || undefined } : s))}
                          className="h-8 w-20 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-900 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus-visible:ring-[#3FA7B6]"
                        />
                      </div>
                    )}
                  </label>
                );
              })}
            </div>
          )}
        </Card>

        <Card title="Notes">
          <textarea
            value={form.notes ?? ''}
            onChange={(e) => handleChange('notes', e.target.value)}
            rows={3}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus-visible:ring-[#3FA7B6]"
            placeholder="Internal notes about this doctor..."
          />
          {errors.notes && <p className="mt-1 text-sm text-red-500">{errors.notes}</p>}
        </Card>

        <div className="flex justify-end gap-3">
          <Button variant="secondary" type="button" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Create Doctor
          </Button>
        </div>
      </form>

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
