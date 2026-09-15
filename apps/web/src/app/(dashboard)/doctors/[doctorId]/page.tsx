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
import { Stethoscope, Calendar, Clock, Syringe, Scissors, Edit, Archive, Power, PowerOff, ArrowLeft } from 'lucide-react';

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

interface Doctor {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  license_number: string | null;
  specialty_id: string | null;
  biography: string | null;
  color: string;
  max_daily_appointments: number;
  before_buffer_minutes: number;
  after_buffer_minutes: number;
  booking_visibility: string;
  online_booking_enabled: boolean;
  status: string;
  notes: string | null;
  photo_url: string | null;
  specialties: { name: string } | null;
  created_at: string;
}

interface WorkingHour {
  id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  is_active: boolean;
}

interface BreakRecord {
  id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  reason: string | null;
}

interface Holiday {
  id: string;
  start_date: string;
  end_date: string;
  reason: string | null;
}

interface ServiceAssignment {
  id: string;
  service_id: string;
  duration_minutes: number;
  price: number;
  before_buffer_minutes: number;
  after_buffer_minutes: number;
  services: {
    name: string;
    name_ar: string | null;
    duration_minutes: number;
    price: number;
    color: string;
  };
}

type Tab = 'profile' | 'schedule' | 'breaks' | 'holidays' | 'services';

const STATUS_VARIANTS: Record<string, 'success' | 'warning' | 'danger'> = {
  active: 'success',
  inactive: 'warning',
  archived: 'danger',
};

export default function DoctorDetailPage() {
  const t = useTranslations();
  const params = useParams();
  const router = useRouter();
  const { profile } = useAuth();
  const { can } = usePermissions();
  const doctorId = params.doctorId as string;

  const [loading, setLoading] = useState(true);
  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [workingHours, setWorkingHours] = useState<WorkingHour[]>([]);
  const [breaks, setBreaks] = useState<BreakRecord[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [services, setServices] = useState<ServiceAssignment[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('profile');
  const [statusModal, setStatusModal] = useState<{ open: boolean; action: 'active' | 'inactive' | 'archived' }>({ open: false, action: 'active' });
  const [toast, setToast] = useState<{ open: boolean; title: string; description?: string; variant?: 'success' | 'error' }>({ open: false, title: '' });

  const canEdit = can.manage('doctor');
  const canDelete = can.manage('doctor');

  useEffect(() => {
    if (!profile?.clinic_id || !doctorId) return;
    const load = async () => {
      setLoading(true);
      try {
        const [doctorRes, hoursRes, breaksRes, holidaysRes, servicesRes] = await Promise.all([
          fetch(`/api/doctors/${doctorId}`),
          fetch(`/api/doctors/${doctorId}/working-hours`),
          fetch(`/api/doctors/${doctorId}/breaks`),
          fetch(`/api/doctors/${doctorId}/holidays`),
          fetch(`/api/doctors/${doctorId}/services`),
        ]);

        if (!doctorRes.ok) {
          if (doctorRes.status === 404) setNotFound(true);
          throw new Error('Failed to load doctor');
        }

        const [doctorData, hoursData, breaksData, holidaysData, servicesData] = await Promise.all([
          doctorRes.json(),
          hoursRes.json(),
          breaksRes.json(),
          holidaysRes.json(),
          servicesRes.json(),
        ]);

        setDoctor(doctorData);
        setWorkingHours(Array.isArray(hoursData) ? hoursData : []);
        setBreaks(Array.isArray(breaksData) ? breaksData : []);
        setHolidays(Array.isArray(holidaysData) ? holidaysData : []);
        setServices(Array.isArray(servicesData) ? servicesData : []);
      } catch {
        setToast({ open: true, title: t('common.error'), variant: 'error' });
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [doctorId, profile, t]);

  const handleStatusChange = async () => {
    if (!doctor) return;
    try {
      const res = await fetch(`/api/doctors/${doctorId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: statusModal.action }),
      });
      if (!res.ok) throw new Error('Failed to update status');
      setDoctor((prev) => prev ? { ...prev, status: statusModal.action } : null);
      setStatusModal({ open: false, action: 'active' });
      setToast({ open: true, title: `Doctor ${statusModal.action === 'active' ? 'activated' : statusModal.action === 'inactive' ? 'deactivated' : 'archived'} successfully`, variant: 'success' });
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    }
  };

  const openStatusModal = (action: 'active' | 'inactive' | 'archived') => {
    setStatusModal({ open: true, action });
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (notFound || !doctor) {
    return (
      <div className="space-y-6">
        <Button variant="ghost" onClick={() => router.push('/doctors')}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Doctors
        </Button>
        <Card className="py-12 text-center">
          <Stethoscope className="mx-auto mb-3 h-12 w-12 text-[#64748B]" />
          <h2 className="text-lg font-semibold text-[#0F172A]">Doctor not found</h2>
          <p className="mt-1 text-sm text-[#64748B]">The doctor you are looking for does not exist or has been removed.</p>
          <Button className="mt-4" onClick={() => router.push('/doctors')}>View All Doctors</Button>
        </Card>
      </div>
    );
  }

  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: 'profile', label: 'Profile', icon: <Stethoscope className="h-4 w-4" /> },
    { key: 'schedule', label: 'Schedule', icon: <Calendar className="h-4 w-4" /> },
    { key: 'breaks', label: 'Breaks', icon: <Clock className="h-4 w-4" /> },
    { key: 'holidays', label: 'Holidays', icon: <Syringe className="h-4 w-4" /> },
    { key: 'services', label: 'Services', icon: <Scissors className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => router.push('/doctors')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold text-white" style={{ backgroundColor: doctor.color || '#2563EB' }}>
              {doctor.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#0F172A]">{doctor.name}</h1>
              <p className="text-sm text-[#64748B]">{doctor.specialties?.name ?? 'General'}</p>
            </div>
            <Badge variant={STATUS_VARIANTS[doctor.status] ?? 'default'} size="sm">{doctor.status}</Badge>
          </div>
        </div>
        <div className="flex gap-2">
          {canEdit && (
            <Button variant="secondary" onClick={() => router.push(`/doctors/${doctorId}/edit`)}>
              <Edit className="mr-2 h-4 w-4" />
              Edit
            </Button>
          )}
          {canDelete && doctor.status === 'active' && (
            <Button variant="secondary" onClick={() => openStatusModal('inactive')}>
              <PowerOff className="mr-2 h-4 w-4" />
              Deactivate
            </Button>
          )}
          {canDelete && doctor.status === 'inactive' && (
            <Button variant="success" onClick={() => openStatusModal('active')}>
              <Power className="mr-2 h-4 w-4" />
              Activate
            </Button>
          )}
          {canDelete && doctor.status !== 'archived' && (
            <Button variant="danger" onClick={() => openStatusModal('archived')}>
              <Archive className="mr-2 h-4 w-4" />
              Archive
            </Button>
          )}
        </div>
      </div>

      <div className="flex gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === tab.key ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'profile' && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card title="Contact Information">
            <div className="space-y-3">
              <div><p className="text-xs text-[#64748B]">Email</p><p className="text-sm text-[#0F172A]">{doctor.email || '—'}</p></div>
              <div><p className="text-xs text-[#64748B]">Phone</p><p className="text-sm text-[#0F172A]">{doctor.phone || '—'}</p></div>
              <div><p className="text-xs text-[#64748B]">License Number</p><p className="text-sm text-[#0F172A]">{doctor.license_number || '—'}</p></div>
            </div>
          </Card>
          <Card title="Schedule Preferences">
            <div className="space-y-3">
              <div><p className="text-xs text-[#64748B]">Max Daily Appointments</p><p className="text-sm text-[#0F172A]">{doctor.max_daily_appointments}</p></div>
              <div><p className="text-xs text-[#64748B]">Before Buffer</p><p className="text-sm text-[#0F172A]">{doctor.before_buffer_minutes} min</p></div>
              <div><p className="text-xs text-[#64748B]">After Buffer</p><p className="text-sm text-[#0F172A]">{doctor.after_buffer_minutes} min</p></div>
              <div><p className="text-xs text-[#64748B]">Booking Visibility</p><p className="text-sm text-[#0F172A]">{doctor.booking_visibility}</p></div>
              <div><p className="text-xs text-[#64748B]">Online Booking</p><p className="text-sm text-[#0F172A]">{doctor.online_booking_enabled ? 'Enabled' : 'Disabled'}</p></div>
            </div>
          </Card>
          {doctor.biography && (
            <Card title="Biography" className="md:col-span-2">
              <p className="text-sm text-[#64748B] whitespace-pre-wrap">{doctor.biography}</p>
            </Card>
          )}
          {doctor.notes && (
            <Card title="Notes" className="md:col-span-2">
              <p className="text-sm text-[#64748B] whitespace-pre-wrap">{doctor.notes}</p>
            </Card>
          )}
        </div>
      )}

      {activeTab === 'schedule' && (
        <Card title="Weekly Working Hours">
          {workingHours.length === 0 ? (
            <p className="text-sm text-[#64748B]">No working hours configured.</p>
          ) : (
            <div className="space-y-2">
              {DAY_NAMES.map((name, i) => {
                const wh = workingHours.find((h) => h.day_of_week === i);
                return (
                  <div key={i} className="flex items-center gap-4 rounded-xl border border-[#E2E8F0] p-3">
                    <span className="w-28 text-sm font-medium text-[#0F172A]">{name.charAt(0).toUpperCase() + name.slice(1)}</span>
                    {wh?.is_active ? (
                      <Badge variant="success" size="sm">{wh.start_time} — {wh.end_time}</Badge>
                    ) : (
                      <Badge variant="default" size="sm">Day off</Badge>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {activeTab === 'breaks' && (
        <Card title="Break Slots">
          {breaks.length === 0 ? (
            <p className="text-sm text-[#64748B]">No break slots configured.</p>
          ) : (
            <div className="space-y-2">
              {breaks.map((b) => (
                <div key={b.id} className="flex items-center gap-4 rounded-xl border border-[#E2E8F0] p-3">
                  <Badge variant="warning" size="sm">{(DAY_NAMES[b.day_of_week] ?? '').charAt(0).toUpperCase() + (DAY_NAMES[b.day_of_week] ?? '').slice(1)}</Badge>
                  <span className="text-sm text-[#0F172A]">{b.start_time} — {b.end_time}</span>
                  {b.reason && <span className="text-xs text-[#64748B]">({b.reason})</span>}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {activeTab === 'holidays' && (
        <Card title="Holidays">
          {holidays.length === 0 ? (
            <p className="text-sm text-[#64748B]">No holidays configured.</p>
          ) : (
            <div className="space-y-2">
              {holidays.map((h) => (
                <div key={h.id} className="flex items-center gap-4 rounded-xl border border-[#E2E8F0] p-3">
                  <span className="text-sm text-[#0F172A]">{h.start_date}{h.end_date !== h.start_date ? ` — ${h.end_date}` : ''}</span>
                  {h.reason && <span className="text-xs text-[#64748B]">({h.reason})</span>}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {activeTab === 'services' && (
        <Card title="Assigned Services">
          {services.length === 0 ? (
            <p className="text-sm text-[#64748B]">No services assigned.</p>
          ) : (
            <div className="space-y-3">
              {services.map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded-xl border border-[#E2E8F0] p-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ backgroundColor: s.services.color + '20' }}>
                      <div className="h-3 w-3 rounded-full" style={{ backgroundColor: s.services.color }} />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-[#0F172A]">{s.services.name}</p>
                      <p className="text-xs text-[#64748B]">
                        {s.duration_minutes} min | ${s.price}
                        {s.duration_minutes !== s.services.duration_minutes && <span className="ml-2 text-[#F59E0B]">(overridden)</span>}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-3 text-xs text-[#64748B]">
                    <span>Buffer: {s.before_buffer_minutes}/{s.after_buffer_minutes} min</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <Modal
        open={statusModal.open}
        onOpenChange={(open) => { if (!open) setStatusModal((prev) => ({ ...prev, open: false })); }}
        title={`${statusModal.action === 'active' ? 'Activate' : statusModal.action === 'inactive' ? 'Deactivate' : 'Archive'} Doctor`}
        description={`Are you sure you want to ${statusModal.action === 'active' ? 'activate' : statusModal.action === 'inactive' ? 'deactivate' : 'archive'} this doctor?`}
      >
        <div className="flex justify-end gap-3">
          <Button variant="secondary" type="button" onClick={() => setStatusModal((prev) => ({ ...prev, open: false }))}>
            Cancel
          </Button>
          <Button
            variant={statusModal.action === 'active' ? 'success' : 'danger'}
            onClick={handleStatusChange}
          >
            Confirm
          </Button>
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
