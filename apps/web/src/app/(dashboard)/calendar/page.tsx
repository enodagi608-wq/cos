'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Toast } from '@/components/ui/Toast';
import { EmptyState } from '@/components/ui/EmptyState';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Clock, User, Phone } from 'lucide-react';

const HOUR_HEIGHT = 60;
const HOURS = Array.from({ length: 24 }, (_, i) => i);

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

interface Doctor {
  id: string;
  name: string;
  color: string;
}

interface Patient {
  id: string;
  name: string;
  phone: string | null;
}

interface Service {
  id: string;
  name: string;
  name_ar: string | null;
}

interface Appointment {
  id: string;
  appointment_number: string;
  start_time: string;
  end_time: string;
  status: string;
  notes: string | null;
  doctors: Doctor;
  patients: Patient;
  services: Service;
}

interface DoctorOption {
  id: string;
  name: string;
}

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function getWeekDays(date: Date, startOnSaturday: boolean): Date[] {
  const day = date.getDay();
  const diff = startOnSaturday ? (day === 6 ? 0 : day + 1) : day;
  const start = new Date(date);
  start.setDate(date.getDate() - diff);
  start.setHours(0, 0, 0, 0);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
}

function formatDateRange(days: Date[], locale: string): string {
  const first = days[0];
  if (!first) return '';
  const isAr = locale.startsWith('ar');
  const loc = isAr ? 'ar-SA' : 'en-US';
  if (days.length === 1) {
    return first.toLocaleDateString(loc, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  }
  const last = days[days.length - 1];
  if (!last) return '';
  const start = first.toLocaleDateString(loc, { month: 'short', day: 'numeric' });
  const end = last.toLocaleDateString(loc, { month: 'short', day: 'numeric', year: 'numeric' });
  return `${start} — ${end}`;
}

function formatHour(hour: number, locale: string): string {
  if (locale.startsWith('ar')) {
    return `${String(hour).padStart(2, '0')}:00`;
  }
  const d = new Date();
  d.setHours(hour, 0, 0, 0);
  return d.toLocaleTimeString('en-US', { hour: 'numeric', hour12: true });
}

export default function CalendarPage() {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const { profile } = useAuth();

  const isRtl = locale.startsWith('ar');

  const [view, setView] = useState<'day' | 'week'>('week');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [doctorFilter, setDoctorFilter] = useState('');
  const [doctors, setDoctors] = useState<DoctorOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ open: boolean; title: string; variant?: 'success' | 'error' }>({ open: false, title: '' });
  const scrollRef = useRef<HTMLDivElement>(null);

  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const effectiveView = isMobile ? 'day' : view;

  const getDisplayDays = useCallback(() => {
    if (effectiveView === 'day') return [new Date(currentDate)];
    return getWeekDays(currentDate, isRtl);
  }, [currentDate, effectiveView, isRtl]);

  const displayDays = getDisplayDays();

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 7 * HOUR_HEIGHT;
    }
  }, [effectiveView]);

  useEffect(() => {
    if (!profile?.clinic_id) return;
    fetch('/api/doctors?page_size=500')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.data)) setDoctors(d.data.map((doc: { id: string; name: string }) => ({ id: doc.id, name: doc.name })));
      })
      .catch(() => {});
  }, [profile]);

  const loadAppointments = useCallback(async () => {
    if (!profile?.clinic_id) return;
    setLoading(true);
    try {
      const days = getDisplayDays();
      const firstDay = days[0];
      const lastDay = days[days.length - 1];
      if (!firstDay || !lastDay) return;
      const dateFrom = new Date(firstDay);
      dateFrom.setHours(0, 0, 0, 0);
      const dateTo = new Date(lastDay);
      dateTo.setHours(23, 59, 59, 999);

      const params = new URLSearchParams();
      params.set('date_from', dateFrom.toISOString());
      params.set('date_to', dateTo.toISOString());
      params.set('page_size', '200');
      if (doctorFilter) params.set('doctor_id', doctorFilter);

      const res = await fetch(`/api/appointments?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error();
      setAppointments(data.data ?? []);
    } catch {
      setToast({ open: true, title: t('common.error'), variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [profile, getDisplayDays, doctorFilter, t]);

  useEffect(() => {
    loadAppointments();
  }, [loadAppointments]);

  const navigate = (direction: 'prev' | 'next') => {
    const factor = direction === 'next' ? 1 : -1;
    const d = new Date(currentDate);
    d.setDate(d.getDate() + (effectiveView === 'day' ? factor : factor * 7));
    setCurrentDate(d);
  };

  const goToday = () => setCurrentDate(new Date());

  const appointmentsByDay: Record<string, Appointment[]> = {};
  displayDays.forEach((d) => {
    const key = d.toDateString();
    appointmentsByDay[key] = appointments.filter((a) => isSameDay(new Date(a.start_time), d));
  });

  const gridHeight = HOURS.length * HOUR_HEIGHT;
  const gridCols = effectiveView === 'day' ? 'grid-cols-1' : 'grid-cols-7';

  return (
    <div className="flex flex-col space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={goToday}>
            Today
          </Button>
          <div className="flex items-center">
            <Button variant="ghost" size="icon" onClick={() => navigate('prev')}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={() => navigate('next')}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <h2 className="text-lg font-semibold text-[#0F172A] whitespace-nowrap">
            {formatDateRange(displayDays, locale)}
          </h2>
        </div>
        <div className="flex items-center gap-2">
          {!isMobile && (
            <div className="flex rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-0.5">
              <button
                onClick={() => setView('day')}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                  view === 'day' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                Day
              </button>
              <button
                onClick={() => setView('week')}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                  view === 'week' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                Week
              </button>
            </div>
          )}
          <select
            value={doctorFilter}
            onChange={(e) => setDoctorFilter(e.target.value)}
            className="h-9 rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            <option value="">All Doctors</option>
            {doctors.map((doc) => (
              <option key={doc.id} value={doc.id}>{doc.name}</option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <CalendarSkeleton columns={effectiveView === 'day' ? 1 : 7} />
      ) : appointments.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white">
          <EmptyState
            icon={<CalendarIcon className="h-10 w-10" />}
            title="No appointments for this period"
            description="Try adjusting your filters or date range."
          />
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden flex flex-col">
          <div className="flex shrink-0 border-b border-[#E2E8F0] bg-[#F8FAFC]" dir={isRtl ? 'rtl' : 'ltr'}>
            <div className="w-16 shrink-0" />
            <div className={`flex-1 grid ${gridCols}`}>
              {displayDays.map((day, i) => {
                const isToday = isSameDay(day, new Date());
                return (
                  <div
                    key={i}
                    className={`px-2 py-2 text-center border-l border-[#E2E8F0] first:border-l-0 ${
                      isToday ? 'bg-[#2563EB]/5' : ''
                    }`}
                  >
                    <div className="text-xs text-[#64748B] font-medium uppercase">
                      {day.toLocaleDateString(locale === 'ar' ? 'ar-SA' : 'en-US', { weekday: 'short' })}
                    </div>
                    <div className={`text-sm font-semibold mt-0.5 ${isToday ? 'text-[#2563EB]' : 'text-[#0F172A]'}`}>
                      {day.getDate()}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div ref={scrollRef} className="overflow-y-auto" style={{ maxHeight: 'calc(100vh - 280px)' }}>
            <div className="flex" dir={isRtl ? 'rtl' : 'ltr'}>
              <div className="w-16 shrink-0 relative select-none" style={{ height: gridHeight }}>
                {HOURS.map((h) => (
                  <div
                    key={h}
                    className="absolute right-0 left-0 flex items-start justify-end pr-2 text-xs text-[#94A3B8] leading-none"
                    style={{ top: h * HOUR_HEIGHT, height: HOUR_HEIGHT }}
                  >
                    {formatHour(h, locale)}
                  </div>
                ))}
              </div>

              <div className={`flex-1 grid ${gridCols}`}>
                {displayDays.map((day, dayIdx) => {
                  const dayKey = day.toDateString();
                  const dayAppts = appointmentsByDay[dayKey] ?? [];
                  return (
                    <div
                      key={dayIdx}
                      className="relative border-l border-[#E2E8F0] first:border-l-0"
                      style={{ height: gridHeight }}
                    >
                      {HOURS.map((h) => (
                        <div
                          key={h}
                          className="absolute left-0 right-0 border-t border-[#F1F5F9] pointer-events-none"
                          style={{ top: h * HOUR_HEIGHT }}
                        />
                      ))}
                      <HalfHourLines count={HOURS.length} />
                      {isSameDay(day, new Date()) && <CurrentTimeLine />}
                      {dayAppts.map((appt) => {
                        const start = new Date(appt.start_time);
                        const end = new Date(appt.end_time);
                        const startMinutes = start.getHours() * 60 + start.getMinutes();
                        const durationMinutes = Math.max(15, (end.getTime() - start.getTime()) / 60000);
                        const top = (startMinutes / 60) * HOUR_HEIGHT;
                        const height = (durationMinutes / 60) * HOUR_HEIGHT;

                        return (
                          <AppointmentBlock
                            key={appt.id}
                            appointment={appt}
                            top={top}
                            height={Math.max(height, 22)}
                            isDayView={effectiveView === 'day'}
                            locale={locale}
                            onClick={() => router.push(`/appointments/${appt.id}`)}
                          />
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      <Toast
        open={toast.open}
        onOpenChange={(open) => setToast((prev) => ({ ...prev, open }))}
        title={toast.title}
        variant={toast.variant}
      />
    </div>
  );
}

function HalfHourLines({ count }: { count: number }) {
  return (
    <>
      {Array.from({ length: count }).map((_, h) => (
        <div
          key={`half-${h}`}
          className="absolute left-0 right-0 border-t border-dashed border-[#F1F5F9]/60 pointer-events-none"
          style={{ top: h * HOUR_HEIGHT + HOUR_HEIGHT / 2 }}
        />
      ))}
    </>
  );
}

function CurrentTimeLine() {
  const now = new Date();
  const minutes = now.getHours() * 60 + now.getMinutes();
  const top = (minutes / 60) * HOUR_HEIGHT;

  return (
    <div className="absolute left-0 right-0 z-10 pointer-events-none" style={{ top }}>
      <div className="flex items-center">
        <div className="w-2 h-2 rounded-full bg-[#EF4444] shrink-0" />
        <div className="flex-1 h-px bg-[#EF4444]" />
      </div>
    </div>
  );
}

function AppointmentBlock({
  appointment,
  top,
  height,
  isDayView,
  locale,
  onClick,
}: {
  appointment: Appointment;
  top: number;
  height: number;
  isDayView: boolean;
  locale: string;
  onClick: () => void;
}) {
  const start = new Date(appointment.start_time);
  const end = new Date(appointment.end_time);
  const timeFmt: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit', hour12: !locale.startsWith('ar') };
  const timeStr = `${start.toLocaleTimeString('en-US', timeFmt)} - ${end.toLocaleTimeString('en-US', timeFmt)}`;
  const serviceName = locale.startsWith('ar') && appointment.services.name_ar
    ? appointment.services.name_ar
    : appointment.services.name;
  const doctorColor = appointment.doctors.color || '#2563EB';

  return (
    <div
      onClick={onClick}
      className="absolute left-0.5 right-0.5 rounded-lg cursor-pointer transition-all hover:brightness-95 overflow-hidden group"
      style={{
        top,
        height,
        borderLeft: `3px solid ${doctorColor}`,
        backgroundColor: `${doctorColor}12`,
      }}
    >
      {isDayView ? (
        <div className="px-2 py-1.5 text-xs h-full flex flex-col gap-0.5 overflow-hidden">
          <div className="flex items-center gap-1 font-medium text-[#0F172A] truncate">
            <User className="h-3 w-3 shrink-0 text-[#64748B]" />
            <span className="truncate">{appointment.patients.name}</span>
          </div>
          {appointment.patients.phone && (
            <div className="flex items-center gap-1 text-[#64748B] truncate">
              <Phone className="h-2.5 w-2.5 shrink-0" />
              <span className="truncate">{appointment.patients.phone}</span>
            </div>
          )}
          <div className="flex items-center gap-1 text-[#64748B] truncate">
            <Clock className="h-2.5 w-2.5 shrink-0" />
            <span className="truncate">{timeStr}</span>
          </div>
          <div className="text-[#64748B] truncate">{serviceName}</div>
          {appointment.notes && (
            <div className="text-[#94A3B8] truncate italic">{appointment.notes}</div>
          )}
          <div className="mt-auto pt-0.5">
            <Badge variant={STATUS_VARIANTS[appointment.status] ?? 'default'} size="sm">
              {appointment.status.replace(/_/g, ' ')}
            </Badge>
          </div>
        </div>
      ) : (
        <div className="px-1.5 py-1 text-[11px] h-full flex flex-col gap-0.5 overflow-hidden">
          <div className="font-medium text-[#0F172A] truncate leading-tight">
            {appointment.patients.name}
          </div>
          <div className="text-[#64748B] truncate leading-tight">{serviceName}</div>
          <div className="flex items-center gap-1 mt-auto">
            <span className="text-[#94A3B8] text-[10px]">
              {start.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })}
            </span>
            <Badge variant={STATUS_VARIANTS[appointment.status] ?? 'default'} size="sm">
              {appointment.status.replace(/_/g, ' ')}
            </Badge>
          </div>
        </div>
      )}
    </div>
  );
}

function CalendarSkeleton({ columns }: { columns: number }) {
  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
      <div className="flex border-b border-[#E2E8F0] bg-[#F8FAFC]">
        <div className="w-16 shrink-0" />
        {Array.from({ length: columns }).map((_, i) => (
          <div key={i} className="flex-1 px-2 py-3">
            <div className="h-3 w-10 bg-[#E2E8F0] rounded animate-pulse mx-auto" />
            <div className="h-5 w-6 bg-[#E2E8F0] rounded animate-pulse mx-auto mt-1" />
          </div>
        ))}
      </div>
      <div className="p-4 space-y-4 animate-pulse">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex gap-4">
            <div className="w-16 h-4 bg-[#E2E8F0] rounded shrink-0" />
            <div className={`flex-1 grid ${columns === 1 ? 'grid-cols-1' : 'grid-cols-7'} gap-2`}>
              {Array.from({ length: columns }).map((_, j) => (
                <div key={j} className="h-4 bg-[#E2E8F0] rounded" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
