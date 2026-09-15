export interface TimeSlot {
  start_time: string;
  end_time: string;
  available: boolean;
}

export interface WorkingHours {
  start_time: string;
  end_time: string;
  is_active: boolean;
}

export interface BreakSlot {
  start_time: string;
  end_time: string;
}

export interface ExistingAppointment {
  start_time: string;
  end_time: string;
}

export interface DoctorSettings {
  before_buffer_minutes: number;
  after_buffer_minutes: number;
}

export interface SchedulingInput {
  date: string;
  workingHours: WorkingHours | null;
  breaks: BreakSlot[];
  isHoliday: boolean;
  existingAppointments: ExistingAppointment[];
  doctorSettings: DoctorSettings | null;
  slotInterval: number;
  serviceDuration: number;
  serviceBeforeBuffer?: number;
  serviceAfterBuffer?: number;
}

export function generateAvailableSlots(input: SchedulingInput): TimeSlot[] {
  if (input.isHoliday || !input.workingHours?.is_active) {
    return [];
  }

  const hours = input.workingHours;
  const beforeBuffer = input.serviceBeforeBuffer ?? input.doctorSettings?.before_buffer_minutes ?? 5;
  const afterBuffer = input.serviceAfterBuffer ?? input.doctorSettings?.after_buffer_minutes ?? 5;
  const duration = input.serviceDuration;
  const interval = Math.max(1, input.slotInterval);

  const dayStart = parseTime(hours.start_time);
  const dayEnd = parseTime(hours.end_time);

  const breakRanges = input.breaks.map(b => ({
    start: parseTime(b.start_time),
    end: parseTime(b.end_time),
  }));

  const existingRanges = input.existingAppointments.map(a => ({
    start: clampToDay(getMinutesSinceMidnight(new Date(a.start_time)) - beforeBuffer, dayStart, dayEnd),
    end: clampToDay(getMinutesSinceMidnight(new Date(a.end_time)) + afterBuffer, dayStart, dayEnd),
  }));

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

    current += interval;
  }

  return slots;
}

export function parseTime(timeStr: string): number {
  const parts = timeStr.split(':').map(Number);
  const h = parts[0] ?? 0;
  const m = parts[1] ?? 0;
  return h * 60 + m;
}

export function getMinutesSinceMidnight(date: Date): number {
  return date.getUTCHours() * 60 + date.getUTCMinutes();
}

export function minutesToTimeStr(minutes: number): string {
  const clamped = Math.max(0, Math.min(1439, minutes));
  const h = Math.floor(clamped / 60).toString().padStart(2, '0');
  const m = (clamped % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}

function clampToDay(value: number, dayStart: number, dayEnd: number): number {
  return Math.max(dayStart, Math.min(dayEnd, value));
}

export function isSlotAvailable(
  slotStart: number,
  slotEnd: number,
  breakRanges: { start: number; end: number }[],
  existingRanges: { start: number; end: number }[],
): boolean {
  const duringBreak = breakRanges.some(b => slotStart < b.end && slotEnd > b.start);
  const overlapping = existingRanges.some(e => slotStart < e.end && slotEnd > e.start);
  return !duringBreak && !overlapping;
}

export function hasOverlap(
  start1: number, end1: number,
  start2: number, end2: number,
): boolean {
  return start1 < end2 && end1 > start2;
}
