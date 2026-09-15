import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { internalError } from '@/lib/api/errors';

export const runtime = 'nodejs';

/**
 * Clinic-facing booking analytics (staff only).
 * Funnel (started → confirmed), popular doctors/services, waitlist conversions.
 */
export async function GET(request: NextRequest) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();
    const url = new URL(request.url);
    const days = Math.min(90, Math.max(1, parseInt(url.searchParams.get('days') ?? '30', 10)));

    const since = new Date();
    since.setDate(since.getDate() - days);
    const sinceIso = since.toISOString();

    const [events, appointments, waitlistRows] = await Promise.all([
      supabase
        .from('booking_events')
        .select('event_type, created_at')
        .eq('clinic_id', clinicId)
        .gte('created_at', sinceIso),
      supabase
        .from('appointments')
        .select('doctor_id, service_id, status, source, created_at')
        .eq('clinic_id', clinicId)
        .eq('source', 'online_booking')
        .gte('created_at', sinceIso),
      supabase
        .from('waitlist')
        .select('status')
        .eq('clinic_id', clinicId)
        .gte('created_at', sinceIso),
    ]);

    const eventList = events.data ?? [];
    const apptList = appointments.data ?? [];

    const countBy = (arr: { event_type?: string }[], type: string) => arr.filter(e => e.event_type === type).length;

    const funnel = {
      wizard_started: countBy(eventList, 'wizard_started'),
      reached_patient_info: countBy(eventList, 'step_patient_info'),
      booking_submitted: countBy(eventList, 'booking_submitted'),
      booking_confirmed: countBy(eventList, 'booking_confirmed'),
      booking_failed: countBy(eventList, 'booking_failed'),
      abandonment_rate: (() => {
        const started = countBy(eventList, 'wizard_started');
        const confirmed = countBy(eventList, 'booking_confirmed');
        if (started === 0) return 0;
        return Math.round(((started - confirmed) / started) * 1000) / 10;
      })(),
    };

    const doctorCounts = new Map<string, number>();
    const serviceCounts = new Map<string, number>();
    for (const a of apptList) {
      doctorCounts.set(a.doctor_id, (doctorCounts.get(a.doctor_id) ?? 0) + 1);
      serviceCounts.set(a.service_id, (serviceCounts.get(a.service_id) ?? 0) + 1);
    }

    const doctorIds = [...doctorCounts.keys()];
    const serviceIds = [...serviceCounts.keys()];

    const [doctors, services] = await Promise.all([
      doctorIds.length > 0
        ? supabase.from('doctors').select('id, name').in('id', doctorIds)
        : Promise.resolve({ data: [] }),
      serviceIds.length > 0
        ? supabase.from('services').select('id, name').in('id', serviceIds)
        : Promise.resolve({ data: [] }),
    ]);

    const doctorMap = new Map((doctors.data ?? []).map(d => [d.id, d.name]));
    const serviceMap = new Map((services.data ?? []).map(s => [s.id, s.name]));

    const waitlistTotal = waitlistRows.data?.length ?? 0;
    const waitlistNotified = waitlistRows.data?.filter(w => w.status === 'notified').length ?? 0;
    const waitlistBooked = waitlistRows.data?.filter(w => w.status === 'booked').length ?? 0;

    return NextResponse.json({
      data: {
        period_days: days,
        funnel,
        popular_doctors: [...doctorCounts.entries()]
          .map(([id, count]) => ({ doctor_id: id, name: doctorMap.get(id) ?? 'Unknown', bookings: count }))
          .sort((a, b) => b.bookings - a.bookings)
          .slice(0, 10),
        popular_services: [...serviceCounts.entries()]
          .map(([id, count]) => ({ service_id: id, name: serviceMap.get(id) ?? 'Unknown', bookings: count }))
          .sort((a, b) => b.bookings - a.bookings)
          .slice(0, 10),
        waitlist: {
          total: waitlistTotal,
          notified: waitlistNotified,
          booked: waitlistBooked,
          conversion_rate: waitlistTotal > 0 ? Math.round((waitlistBooked / waitlistTotal) * 1000) / 10 : 0,
        },
      },
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
