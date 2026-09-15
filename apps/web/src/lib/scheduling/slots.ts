import { createServerSupabaseClient } from '@/lib/supabase/server';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface TimeSlot {
  start_time: string;
  end_time: string;
  available: boolean;
}

export interface SlotGenerationInput {
  doctorId: string;
  date: string;
  clinicId: string;
  serviceDuration?: number;
  serviceBeforeBuffer?: number;
  serviceAfterBuffer?: number;
}

export async function generateSlots(input: SlotGenerationInput, client?: SupabaseClient): Promise<TimeSlot[]> {
  const supabase = client ?? await createServerSupabaseClient();

  const dateObj = new Date(`${input.date}T00:00:00Z`);
  const dayOfWeek = dateObj.getUTCDay();

  const [doctorHours, doctorBreaks, holidays, existingAppointments, doctorData] = await Promise.all([
    supabase
      .from('doctor_working_hours')
      .select('start_time, end_time, is_active')
      .eq('doctor_id', input.doctorId)
      .eq('clinic_id', input.clinicId)
      .eq('day_of_week', dayOfWeek)
      .single(),
    supabase
      .from('doctor_breaks')
      .select('start_time, end_time')
      .eq('doctor_id', input.doctorId)
      .eq('clinic_id', input.clinicId)
      .eq('day_of_week', dayOfWeek),
    supabase
      .from('holidays')
      .select('id')
      .eq('clinic_id', input.clinicId)
      .eq('date', input.date)
      .maybeSingle(),
    supabase
      .from('appointments')
      .select('start_time, end_time, buffer_start, buffer_end')
      .eq('doctor_id', input.doctorId)
      .eq('clinic_id', input.clinicId)
      .gte('start_time', `${input.date}T00:00:00Z`)
      .lt('start_time', `${input.date}T23:59:59Z`)
      .is('deleted_at', null)
      .in('status', ['pending', 'confirmed', 'checked_in', 'waiting', 'in_progress']),
    supabase
      .from('doctors')
      .select('before_buffer_minutes, after_buffer_minutes')
      .eq('id', input.doctorId)
      .single(),
  ]);

  if (holidays.data || !doctorHours.data?.is_active) {
    return [];
  }

  const hours = doctorHours.data;
  const breaks = doctorBreaks.data ?? [];
  const existing = existingAppointments.data ?? [];
  const doctor = doctorData.data;

  const beforeBuffer = input.serviceBeforeBuffer ?? doctor?.before_buffer_minutes ?? 5;
  const afterBuffer = input.serviceAfterBuffer ?? doctor?.after_buffer_minutes ?? 5;
  const duration = input.serviceDuration ?? 30;

  const dayStart = parseTime(hours.start_time);
  const dayEnd = parseTime(hours.end_time);
  const slotInterval = 15;

  const breakRanges = breaks.map(b => ({
    start: parseTime(b.start_time),
    end: parseTime(b.end_time),
  }));

  const existingRanges = existing.map(a => {
    const aStart = new Date(a.start_time).getTime() - beforeBuffer * 60 * 1000;
    const aEnd = new Date(a.end_time).getTime() + afterBuffer * 60 * 1000;
    return { start: getMinutesSinceMidnight(new Date(aStart)), end: getMinutesSinceMidnight(new Date(aEnd)) };
  });

  const slots: TimeSlot[] = [];
  let current = dayStart;

  while (current + duration <= dayEnd) {
    const slotEnd = current + duration;
    const isDuringBreak = breakRanges.some(b => current < b.end && slotEnd > b.start);
    const isOverlapping = existingRanges.some(e => current < e.end && slotEnd > e.start);

    slots.push({
      start_time: `${input.date}T${minutesToTimeStr(current)}:00Z`,
      end_time: `${input.date}T${minutesToTimeStr(slotEnd)}:00Z`,
      available: !isDuringBreak && !isOverlapping,
    });

    current += slotInterval;
  }

  return slots;
}

function parseTime(timeStr: string): number {
  const parts = timeStr.split(':').map(Number);
  const h = parts[0] ?? 0;
  const m = parts[1] ?? 0;
  return h * 60 + m;
}

function getMinutesSinceMidnight(date: Date): number {
  return date.getUTCHours() * 60 + date.getUTCMinutes();
}

function minutesToTimeStr(minutes: number): string {
  const h = Math.floor(minutes / 60).toString().padStart(2, '0');
  const m = (minutes % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}
