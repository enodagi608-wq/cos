'use client';

import { useState, useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { usePermissions } from '@/lib/permissions/usePermissions';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Toast } from '@/components/ui/Toast';
import { Skeleton, CardSkeleton } from '@/components/ui/Skeleton';
import { doctorSchema, type DoctorInput } from '@/lib/validators/doctor';
import { Upload, Stethoscope, Plus, Trash2, ArrowLeft } from 'lucide-react';

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

interface DayHours {
  day_of_week: number;
  start_time: string;
  end_time: string;
  is_active: boolean;
}

interface BreakSlot {
  id?: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  reason: string;
}

interface HolidayRecord {
  id?: string;
  start_date: string;
  end_date: string;
  reason: string;
}

interface ServiceAssignment {
  id?: string;
  service_id: string;
  name: string;
  duration_minutes?: number;
  price?: number;
}

export default function EditDoctorPage() {
  const t = useTranslations();
  const params = useParams();
  const router = useRouter();
  const { profile } = useAuth();
  const { can } = usePermissions();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const doctorId = params.doctorId as string;

  const [loading, setLoading] = useState(true);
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
    color: '#2563EB',
    max_daily_appointments: 30,
    before_buffer_minutes: 5,
    after_buffer_minutes: 5,
    booking_visibility: 'visible',
    online_booking_enabled: true,
    status: 'active',
    notes: '',
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [workingHours, setWorkingHours] = useState<DayHours[]>([]);
  const [breaks, setBreaks] = useState<BreakSlot[]>([]);
  const [holidays, setHolidays] = useState<HolidayRecord[]>([]);
  const [assignedServices, setAssignedServices] = useState<ServiceAssignment[]>([]);
  const [availableServices, setAvailableServices] = useState<Array<{ id: string; name: string; duration_minutes: number; price: number }>>([]);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const canEdit = can.manage('doctor');

  useEffect(() => {
    if (!profile?.clinic_id || !doctorId) return;
    const load = async () => {
      setLoading(true);
      try {
        const [doctorRes, hoursRes, breaksRes, holidaysRes, servicesRes, availRes] = await Promise.all([
          fetch(`/api/doctors/${doctorId}`),
          fetch(`/api/doctors/${doctorId}/working-hours`),
          fetch(`/api/doctors/${doctorId}/breaks`),
          fetch(`/api/doctors/${doctorId}/holidays`),
          fetch(`/api/doctors/${doctorId}/services`),
          fetch(`/api/services?page_size=500`),
        ]);

        if (!doctorRes.ok) {
          if (doctorRes.status === 404) setNotFound(true);
          throw new Error('Failed to load doctor');
        }

        const [doctorData, hoursData, breaksData, holidaysData, servicesData, availData] = await Promise.all([
          doctorRes.json(),
          hoursRes.json(),
          breaksRes.json(),
          holidaysRes.json(),
          servicesRes.json(),
          availRes.json(),
        ]);

        setForm({
          name: doctorData.name ?? '',
          email: doctorData.email ?? '',
          phone: doctorData.phone ?? '',
          license_number: doctorData.license_number ?? '',
          specialty_id: doctorData.specialty_id ?? null,
          biography: doctorData.biography ?? '',
          color: doctorData.color ?? '#2563EB',
          max_daily_appointments: doctorData.max_daily_appointments ?? 30,
          before_buffer_minutes: doctorData.before_buffer_minutes ?? 5,
          after_buffer_minutes: doctorData.after_buffer_minutes ?? 5,
          booking_visibility: doctorData.booking_visibility ?? 'visible',
          online_booking_enabled: doctorData.online_booking_enabled ?? true,
          status: doctorData.status ?? 'active',
          notes: doctorData.notes ?? '',
        });
        setPhotoUrl(doctorData.photo_url);

        if (Array.isArray(hoursData)) {
          setWorkingHours(
            DAY_NAMES.map((_, i) => {
              const existing = hoursData.find((d: DayHours) => d.day_of_week === i);
              return existing ?? { day_of_week: i, start_time: '09:00', end_time: '17:00', is_active: false };
            }),
          );
        }

        if (Array.isArray(breaksData)) setBreaks(breaksData);
        if (Array.isArray(holidaysData)) setHolidays(holidaysData);
        if (Array.isArray(servicesData)) {
          setAssignedServices(servicesData.map((s: ServiceAssignment) => ({
            id: s.id,
            service_id: s.service_id,
            name: s.name || '',
            duration_minutes: s.duration_minutes,
            price: s.price,
          })));
        }
        if (Array.isArray(availData.data)) setAvailableServices(availData.data);
      } catch {
        setToast({ open: true, title: t('common.error'), variant: 'error' });
      } finally {
        setLoadingServices(false);
        setLoading(false);
      }
    };
    load();
  }, [doctorId, profile, t]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="space-y-6">
        <Button variant="ghost" onClick={() => router.push('/doctors')}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Doctors
        </Button>
        <Card className="py-12 text-center">
          <Stethoscope className="mx-auto mb-3 h-12 w-12 text-[#64748B]" />
          <h2 className="text-lg font-semibold text-[#0F172A]">Doctor not found</h2>
          <p className="mt-1 text-sm text-[#64748B]">The doctor you are trying to edit does not exist or has been removed.</p>
        </Card>
      </div>
    );
  }

  if (!canEdit) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-[#0F172A]">Edit Doctor</h1>
        <Card className="py-8 text-center">
          <Stethoscope className="mx-auto mb-3 h-10 w-10 text-[#64748B]" />
          <p className="text-sm text-[#64748B]">You do not have permission to edit doctors.</p>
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

  const addHoliday = () => {
    setHolidays((prev) => [...prev, { start_date: '', end_date: '', reason: '' }]);
  };

  const updateHoliday = (index: number, field: keyof HolidayRecord, value: string) => {
    setHolidays((prev) => prev.map((h, i) => (i === index ? { ...h, [field]: value } : h)));
  };

  const removeHoliday = (index: number) => {
    setHolidays((prev) => prev.filter((_, i) => i !== index));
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

    setSaving(true);
    try {
      const updateRes = await fetch(`/api/doctors/${doctorId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...parsed.data, photo_url: photoUrl }),
      });
      if (!updateRes.ok) {
        const err = await updateRes.json();
        throw new Error(err.message);
      }

      await fetch(`/api/doctors/${doctorId}/working-hours`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workingHours: workingHours.filter((d) => d.is_active) }),
      });

      await fetch(`/api/doctors/${doctorId}/breaks`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ breaks: breaks.map(({ id: _id, ...rest }) => rest) }),
      });

      for (const h of holidays) {
        if (h.start_date) {
          if (h.id) {
            await fetch(`/api/doctors/${doctorId}/holidays?id=${h.id}`, { method: 'DELETE' });
          }
          await fetch(`/api/doctors/${doctorId}/holidays`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ start_date: h.start_date, end_date: h.end_date || h.start_date, reason: h.reason }),
          });
        }
      }

          for (const svc of assignedServices) {
        if (svc.id) {
          await fetch(`/api/doctors/${doctorId}/services`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ service_id: svc.service_id, duration_minutes: svc.duration_minutes, price: svc.price }),
          });
        } else {
          await fetch(`/api/doctors/${doctorId}/services`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ service_id: svc.service_id, duration_minutes: svc.duration_minutes, price: svc.price }),
          });
        }
      }

      const allCurrentIds = assignedServices.map((s) => s.service_id);
      const { data: currentAssignments } = await (await fetch(`/api/doctors/${doctorId}/services`)).json();
      if (Array.isArray(currentAssignments)) {
        for (const ca of currentAssignments) {
          if (!allCurrentIds.includes(ca.service_id)) {
            await fetch(`/api/doctors/${doctorId}/services?serviceId=${ca.service_id}`, { method: 'DELETE' });
          }
        }
      }

      setToast({ open: true, title: 'Doctor updated successfully', variant: 'success' });
      setTimeout(() => router.push(`/doctors/${doctorId}`), 500);
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">Edit Doctor</h1>
          <p className="text-sm text-[#64748B]">Update doctor profile and settings</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card title="Basic Information">
          <div className="space-y-4">
            <div className="flex items-center gap-6">
              <div className="relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border border-[#E2E8F0] bg-[#F8FAFC]">
                {photoUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={photoUrl} alt="Doctor photo" className="h-full w-full object-cover" />
                ) : (
                  <Stethoscope className="h-8 w-8 text-[#64748B]" />
                )}
              </div>
              <div>
                <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileSelect} />
                <Button variant="secondary" type="button" loading={uploading} onClick={() => fileInputRef.current?.click()}>
                  <Upload className="mr-2 h-4 w-4" />
                  Upload Photo
                </Button>
                <p className="mt-1 text-xs text-[#64748B]">JPEG, PNG, GIF, WebP. Max 2MB.</p>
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
              <label className="text-sm font-medium text-[#0F172A]">Biography</label>
              <textarea
                value={form.biography ?? ''}
                onChange={(e) => handleChange('biography', e.target.value)}
                rows={3}
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
              />
              {errors.biography && <p className="text-sm text-[#EF4444]">{errors.biography}</p>}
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
              <label className="text-sm font-medium text-[#0F172A]">Booking Visibility</label>
              <select
                value={form.booking_visibility}
                onChange={(e) => handleChange('booking_visibility', e.target.value)}
                className="flex h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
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
                className="h-4 w-4 rounded border-[#E2E8F0] text-[#2563EB]"
              />
              <span className="text-sm text-[#0F172A]">Enable online booking</span>
            </label>
          </div>
        </Card>

        <Card title="Working Hours">
          <div className="space-y-3">
            {workingHours.map((day) => (
              <div key={day.day_of_week} className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E2E8F0] p-3">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={day.is_active}
                    onChange={(e) => updateWorkingHour(day.day_of_week, 'is_active', e.target.checked)}
                    className="h-4 w-4 rounded border-[#E2E8F0] text-[#2563EB]"
                  />
                  <span className="w-28 text-sm font-medium text-[#0F172A]">{(DAY_NAMES[day.day_of_week] ?? '').charAt(0).toUpperCase() + (DAY_NAMES[day.day_of_week] ?? '').slice(1)}</span>
                </label>
                {day.is_active && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input type="time" value={day.start_time} onChange={(e) => updateWorkingHour(day.day_of_week, 'start_time', e.target.value)} className="h-9 rounded-xl border border-[#E2E8F0] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]" />
                    <span className="text-[#64748B]">—</span>
                    <input type="time" value={day.end_time} onChange={(e) => updateWorkingHour(day.day_of_week, 'end_time', e.target.value)} className="h-9 rounded-xl border border-[#E2E8F0] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]" />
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
                <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E2E8F0] p-3">
                  <select
                    value={b.day_of_week}
                    onChange={(e) => updateBreak(i, 'day_of_week', parseInt(e.target.value, 10))}
                    className="h-9 rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                  >
                    {DAY_NAMES.map((name, di) => (
                      <option key={di} value={di}>{name.charAt(0).toUpperCase() + name.slice(1)}</option>
                    ))}
                  </select>
                  <input type="time" value={b.start_time} onChange={(e) => updateBreak(i, 'start_time', e.target.value)} className="h-9 rounded-xl border border-[#E2E8F0] px-3 text-sm" />
                  <span className="text-[#64748B]">—</span>
                  <input type="time" value={b.end_time} onChange={(e) => updateBreak(i, 'end_time', e.target.value)} className="h-9 rounded-xl border border-[#E2E8F0] px-3 text-sm" />
                  <input
                    type="text"
                    value={b.reason}
                    onChange={(e) => updateBreak(i, 'reason', e.target.value)}
                    placeholder="Reason (optional)"
                    className="h-9 flex-1 rounded-xl border border-[#E2E8F0] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                  />
                  <Button variant="ghost" size="icon" type="button" onClick={() => removeBreak(i)}>
                    <Trash2 className="h-4 w-4 text-[#EF4444]" />
                  </Button>
                </div>
              ))}
            </div>
          )}
          <Button variant="secondary" type="button" onClick={addBreak}>
            <Plus className="mr-2 h-4 w-4" />
            Add Break Slot
          </Button>
        </Card>

        <Card title="Holidays">
          {holidays.length > 0 && (
            <div className="mb-4 space-y-2">
              {holidays.map((h, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E2E8F0] p-3">
                  <input type="date" value={h.start_date} onChange={(e) => updateHoliday(i, 'start_date', e.target.value)} className="h-9 rounded-xl border border-[#E2E8F0] px-3 text-sm" />
                  <span className="text-[#64748B]">—</span>
                  <input type="date" value={h.end_date} onChange={(e) => updateHoliday(i, 'end_date', e.target.value)} className="h-9 rounded-xl border border-[#E2E8F0] px-3 text-sm" />
                  <input
                    type="text"
                    value={h.reason}
                    onChange={(e) => updateHoliday(i, 'reason', e.target.value)}
                    placeholder="Reason (optional)"
                    className="h-9 flex-1 rounded-xl border border-[#E2E8F0] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                  />
                  <Button variant="ghost" size="icon" type="button" onClick={() => removeHoliday(i)}>
                    <Trash2 className="h-4 w-4 text-[#EF4444]" />
                  </Button>
                </div>
              ))}
            </div>
          )}
          <Button variant="secondary" type="button" onClick={addHoliday}>
            <Plus className="mr-2 h-4 w-4" />
            Add Holiday
          </Button>
        </Card>

        <Card title="Service Assignments">
          {loadingServices ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : availableServices.length === 0 ? (
            <p className="text-sm text-[#64748B]">No services available.</p>
          ) : (
            <div className="space-y-2">
              {availableServices.map((svc) => {
                const selected = assignedServices.find((s) => s.service_id === svc.id);
                return (
                  <label key={svc.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors ${selected ? 'border-[#2563EB] bg-[#2563EB]/5' : 'border-[#E2E8F0] hover:bg-[#F8FAFC]'}`}>
                    <input
                      type="checkbox"
                      checked={!!selected}
                      onChange={() => toggleService(svc)}
                      className="h-4 w-4 rounded border-[#E2E8F0] text-[#2563EB]"
                    />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-[#0F172A]">{svc.name}</p>
                      <p className="text-xs text-[#64748B]">{svc.duration_minutes} min | ${svc.price}</p>
                    </div>
                    {selected && (
                      <div className="flex gap-2">
                        <input
                          type="number"
                          placeholder="Duration"
                          value={selected.duration_minutes ?? ''}
                          onChange={(e) => setAssignedServices((prev) => prev.map((s) => s.service_id === svc.id ? { ...s, duration_minutes: parseInt(e.target.value, 10) || undefined } : s))}
                          className="h-8 w-20 rounded-lg border border-[#E2E8F0] px-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                        />
                        <input
                          type="number"
                          placeholder="Price"
                          value={selected.price ?? ''}
                          onChange={(e) => setAssignedServices((prev) => prev.map((s) => s.service_id === svc.id ? { ...s, price: parseFloat(e.target.value) || undefined } : s))}
                          className="h-8 w-20 rounded-lg border border-[#E2E8F0] px-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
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
            className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            placeholder="Internal notes about this doctor..."
          />
          {errors.notes && <p className="text-sm text-[#EF4444]">{errors.notes}</p>}
        </Card>

        <div className="flex justify-end gap-3">
          <Button variant="secondary" type="button" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Save Changes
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
