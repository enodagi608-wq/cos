export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { internalError } from '@/lib/api/errors';
import { first } from '@/lib/reports/http';
import {
  startOfLocalDay,
  endOfLocalDay,
  startOfLocalMonth,
  localDateString,
  addDays,
} from '@/lib/reports/dates';

interface RawAppointment {
  start_time: string;
  status: string;
}

interface RawInvoice {
  paid_at: string | null;
  amount: number;
  status: string;
}

interface RawDoctor {
  name: string;
  color: string | null;
}

export interface DashboardSummary {
  clinic: { name: string; timezone: string };
  today: {
    appointments: number;
    completed: number;
    cancelled: number;
    no_show: number;
    waiting: number;
    new_patients: number;
    revenue: number;
  };
  month: { appointments: number; revenue: number; new_patients: number };
  trend14: Array<{ date: string; appointments: number; revenue: number }>;
  waitlist_count: number;
  upcoming: Array<{
    id: string;
    appointment_number: string;
    start_time: string;
    status: string;
    patient_name: string;
    doctor_name: string;
    doctor_color: string | null;
  }>;
  top_doctors: Array<{ name: string; appointments: number }>;
  currency: string | null;
}

export async function GET(_request: NextRequest) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();

    const { data: clinic } = await supabase
      .from('clinics')
      .select('name, timezone, currency')
      .eq('id', clinicId)
      .single();

    const timezone = clinic?.timezone ?? 'Asia/Beirut';
    const now = new Date();
    const todayStart = startOfLocalDay(now, timezone).toISOString();
    const todayEnd = endOfLocalDay(now, timezone).toISOString();
    const monthStart = startOfLocalMonth(now, timezone).toISOString();
    const trendStart = startOfLocalDay(addDays(now, -13), timezone).toISOString();

    const [todayAppts, monthAppts, todayPatients, monthPatients, todayInvoices, monthInvoices, trendAppts, trendInvoices, waitlist, upcoming, topDoctors] =
      await Promise.all([
        supabase.from('appointments').select('status').gte('start_time', todayStart).lt('start_time', todayEnd).eq('clinic_id', clinicId),
        supabase.from('appointments').select('status').gte('start_time', monthStart).lt('start_time', todayEnd).eq('clinic_id', clinicId),
        supabase.from('patients').select('created_at').gte('created_at', todayStart).lt('created_at', todayEnd).eq('clinic_id', clinicId),
        supabase.from('patients').select('created_at').gte('created_at', monthStart).lt('created_at', todayEnd).eq('clinic_id', clinicId),
        supabase.from('invoices').select('paid_at, amount').eq('status', 'paid').gte('paid_at', todayStart).lt('paid_at', todayEnd).eq('clinic_id', clinicId),
        supabase.from('invoices').select('paid_at, amount').eq('status', 'paid').gte('paid_at', monthStart).lt('paid_at', todayEnd).eq('clinic_id', clinicId),
        supabase.from('appointments').select('start_time, status').gte('start_time', trendStart).lt('start_time', todayEnd).eq('clinic_id', clinicId),
        supabase.from('invoices').select('paid_at, amount, status').gte('paid_at', trendStart).lt('paid_at', todayEnd).eq('clinic_id', clinicId),
        supabase.from('waitlist').select('id').eq('status', 'waiting').eq('clinic_id', clinicId),
        supabase
          .from('appointments')
          .select('id, appointment_number, start_time, status, patients(name), doctors(name, color)')
          .gte('start_time', now.toISOString())
          .in('status', ['pending', 'confirmed', 'checked_in', 'waiting'])
          .order('start_time', { ascending: true })
          .limit(6)
          .eq('clinic_id', clinicId),
        supabase
          .from('appointments')
          .select('doctors(name)')
          .gte('start_time', trendStart)
          .lt('start_time', todayEnd)
          .eq('clinic_id', clinicId),
      ]);

    if (todayAppts.error) return internalError('Failed to load appointments');

    const countStatus = (rows: RawAppointment[], status: string): number =>
      rows.filter((r) => r.status === status).length;

    const sumRevenue = (rows: RawInvoice[]): number =>
      rows.reduce((sum, r) => sum + (r.amount ?? 0), 0);

    const todayApptRows = (todayAppts.data ?? []) as RawAppointment[];
    const monthApptRows = (monthAppts.data ?? []) as RawAppointment[];

    const trendDays: Array<{ date: Date; appointments: number; revenue: number }> = [];
    for (let i = 0; i < 14; i += 1) {
      const day = addDays(now, i - 13);
      trendDays.push({ date: day, appointments: 0, revenue: 0 });
    }

    for (const row of (trendAppts.data ?? []) as RawAppointment[]) {
      const day = localDateString(new Date(row.start_time), timezone);
      const bucket = trendDays.find((d) => localDateString(d.date, timezone) === day);
      if (bucket) bucket.appointments += 1;
    }
    for (const row of (trendInvoices.data ?? []) as RawInvoice[]) {
      if (row.status !== 'paid' || !row.paid_at) continue;
      const day = localDateString(new Date(row.paid_at), timezone);
      const bucket = trendDays.find((d) => localDateString(d.date, timezone) === day);
      if (bucket) bucket.revenue += row.amount ?? 0;
    }

    const doctorMap = new Map<string, number>();
    for (const row of (topDoctors.data ?? []) as Array<{ doctors: RawDoctor[] }>) {
      const name = first(row.doctors)?.name ?? 'Unknown';
      doctorMap.set(name, (doctorMap.get(name) ?? 0) + 1);
    }
    const top_doctors = [...doctorMap.entries()]
      .map(([name, appointments]) => ({ name, appointments }))
      .sort((a, b) => b.appointments - a.appointments)
      .slice(0, 5);

    const summary: DashboardSummary = {
      clinic: { name: clinic?.name ?? 'Clinic', timezone },
      today: {
        appointments: todayApptRows.length,
        completed: countStatus(todayApptRows, 'completed'),
        cancelled: countStatus(todayApptRows, 'cancelled'),
        no_show: countStatus(todayApptRows, 'no_show'),
        waiting: countStatus(todayApptRows, 'waiting') + countStatus(todayApptRows, 'checked_in'),
        new_patients: (todayPatients.data ?? []).length,
        revenue: sumRevenue((todayInvoices.data ?? []) as RawInvoice[]),
      },
      month: {
        appointments: monthApptRows.length,
        revenue: sumRevenue((monthInvoices.data ?? []) as RawInvoice[]),
        new_patients: (monthPatients.data ?? []).length,
      },
      trend14: trendDays.map((d) => ({ date: localDateString(d.date, timezone), appointments: d.appointments, revenue: d.revenue })),
      waitlist_count: waitlist.data?.length ?? 0,
      upcoming: (upcoming.data ?? []).map((a) => ({
        id: a.id,
        appointment_number: a.appointment_number,
        start_time: a.start_time,
        status: a.status,
        patient_name: first(a.patients)?.name ?? '—',
        doctor_name: first(a.doctors)?.name ?? '—',
        doctor_color: first(a.doctors)?.color ?? null,
      })),
      top_doctors,
      currency: clinic?.currency ?? 'USD',
    };

    return NextResponse.json(summary);
  } catch (error) {
    if (error instanceof NextResponse) return error;
    console.error('Analytics summary failed:', error);
    return internalError();
  }
}
