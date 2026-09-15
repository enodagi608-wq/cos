import type { Channel } from '@cos/communication';

export interface ReminderSchedule {
  leadMinutes: number;
  sendAt: string;
}

/**
 * Computes reminder send times for an appointment.
 * Pure function — no DB or timezone dependencies (caller converts to UTC).
 */
export function computeReminderSchedule(
  appointmentStartUtc: string,
  leadTimesMinutes: number[],
  nowUtc: string = new Date().toISOString(),
): ReminderSchedule[] {
  const appointmentStart = new Date(appointmentStartUtc).getTime();
  const now = new Date(nowUtc).getTime();

  if (Number.isNaN(appointmentStart)) return [];

  const seen = new Set<number>();
  const schedule: ReminderSchedule[] = [];

  for (const lead of leadTimesMinutes) {
    if (!Number.isFinite(lead) || lead < 1) continue;
    const sendAt = appointmentStart - lead * 60_000;
    if (sendAt <= now || seen.has(sendAt)) continue;
    seen.add(sendAt);
    schedule.push({ leadMinutes: lead, sendAt: new Date(sendAt).toISOString() });
  }

  return schedule.sort((a, b) => a.leadMinutes - b.leadMinutes);
}

export interface ReminderJob {
  type: 'appointment_reminder';
  status: 'pending';
  payload: {
    appointment_id: string;
    clinic_id: string;
    patient_id: string;
    channel: Channel;
    template_code: string;
    lead_minutes: number;
    scheduled_at: string;
    appointment_start: string;
  };
}

/**
 * Builds a reminder job payload for the jobs queue.
 */
export function buildReminderJob(params: {
  appointmentId: string;
  clinicId: string;
  patientId: string;
  channel: Channel;
  leadMinutes: number;
  sendAt: string;
  appointmentStart: string;
}): ReminderJob {
  return {
    type: 'appointment_reminder',
    status: 'pending',
    payload: {
      appointment_id: params.appointmentId,
      clinic_id: params.clinicId,
      patient_id: params.patientId,
      channel: params.channel,
      template_code: 'appointment_reminder',
      lead_minutes: params.leadMinutes,
      scheduled_at: params.sendAt,
      appointment_start: params.appointmentStart,
    },
  };
}

/**
 * Deduplicates jobs that already exist for the same appointment+channel+lead time.
 */
export function dedupeReminders(
  existing: Array<{ payload: { appointment_id?: string; channel?: string; lead_minutes?: number } }>,
  candidates: ReminderJob[],
): ReminderJob[] {
  const keys = new Set(
    existing
      .filter((j) => j.payload?.appointment_id)
      .map((j) => `${j.payload.appointment_id}:${j.payload.channel ?? ''}:${j.payload.lead_minutes ?? ''}`),
  );
  return candidates.filter(
    (c) => !keys.has(`${c.payload.appointment_id}:${c.payload.channel}:${c.payload.lead_minutes}`),
  );
}

/**
 * Validates a lead time array: unique, finite, within [5, 10080] minutes.
 */
export function normalizeLeadTimes(leadTimes: number[]): number[] {
  const cleaned = [...new Set(leadTimes)]
    .filter((t) => Number.isFinite(t) && t >= 5 && t <= 10080)
    .sort((a, b) => a - b);
  return cleaned.length > 0 ? cleaned : [1440];
}

export function isReminderDue(jobScheduledAtUtc: string, nowUtc: string = new Date().toISOString()): boolean {
  return new Date(jobScheduledAtUtc).getTime() <= new Date(nowUtc).getTime();
}
