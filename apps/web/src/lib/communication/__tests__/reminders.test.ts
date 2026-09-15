import { describe, it, expect } from 'vitest';
import {
  computeReminderSchedule,
  buildReminderJob,
  dedupeReminders,
  normalizeLeadTimes,
  isReminderDue,
} from '../reminders';

const APPT = '2026-08-10T10:30:00.000Z';

describe('computeReminderSchedule', () => {
  it('computes correct send times from lead times', () => {
    const schedule = computeReminderSchedule(APPT, [1440, 120], '2026-08-01T00:00:00.000Z');
    expect(schedule).toHaveLength(2);
    expect(schedule[0]?.leadMinutes).toBe(120);
    expect(schedule[0]?.sendAt).toBe('2026-08-10T08:30:00.000Z');
    expect(schedule[1]?.leadMinutes).toBe(1440);
    expect(schedule[1]?.sendAt).toBe('2026-08-09T10:30:00.000Z');
  });

  it('sorts by lead time ascending', () => {
    const schedule = computeReminderSchedule(APPT, [2880, 60, 720], '2026-08-01T00:00:00.000Z');
    expect(schedule.map((s) => s.leadMinutes)).toEqual([60, 720, 2880]);
  });

  it('filters out reminders that are already due', () => {
    // now = Aug 9 12:00 UTC. 1440min lead = Aug 9 10:30 → already due, excluded.
    // 60min (Aug 10 09:30) and 120min (Aug 10 08:30) are still in the future → included.
    const schedule = computeReminderSchedule(APPT, [1440, 120, 60], '2026-08-09T12:00:00.000Z');
    expect(schedule).toHaveLength(2);
    expect(schedule.map((s) => s.leadMinutes)).toEqual([60, 120]);
  });

  it('returns empty for invalid date', () => {
    expect(computeReminderSchedule('not-a-date', [120])).toEqual([]);
  });

  it('deduplicates identical lead times', () => {
    const schedule = computeReminderSchedule(APPT, [120, 120, 60], '2026-08-01T00:00:00.000Z');
    expect(schedule).toHaveLength(2);
  });

  it('ignores non-finite and zero lead times', () => {
    const schedule = computeReminderSchedule(APPT, [0, NaN, Infinity, 120], '2026-08-01T00:00:00.000Z');
    expect(schedule).toHaveLength(1);
    expect(schedule[0]?.leadMinutes).toBe(120);
  });
});

describe('normalizeLeadTimes', () => {
  it('sorts, dedupes, and clamps to valid range', () => {
    expect(normalizeLeadTimes([2880, 120, 1440, 120])).toEqual([120, 1440, 2880]);
    expect(normalizeLeadTimes([1, 50000])).toEqual([1440]);
    expect(normalizeLeadTimes([10080])).toEqual([10080]);
  });

  it('returns default when empty', () => {
    expect(normalizeLeadTimes([])).toEqual([1440]);
  });
});

describe('buildReminderJob', () => {
  it('builds a valid job payload', () => {
    const job = buildReminderJob({
      appointmentId: 'appt-1',
      clinicId: 'clinic-1',
      patientId: 'patient-1',
      channel: 'whatsapp',
      leadMinutes: 120,
      sendAt: '2026-08-10T08:30:00.000Z',
      appointmentStart: APPT,
    });
    expect(job.type).toBe('appointment_reminder');
    expect(job.status).toBe('pending');
    expect(job.payload).toMatchObject({
      appointment_id: 'appt-1',
      clinic_id: 'clinic-1',
      patient_id: 'patient-1',
      channel: 'whatsapp',
      template_code: 'appointment_reminder',
      lead_minutes: 120,
    });
  });
});

describe('dedupeReminders', () => {
  it('removes candidates that already exist for same appointment+channel+lead', () => {
    const existing = [
      { payload: { appointment_id: 'a1', channel: 'whatsapp', lead_minutes: 120 } },
      { payload: { appointment_id: 'a1', channel: 'email', lead_minutes: 1440 } },
    ];
    const candidates = [
      buildReminderJob({ appointmentId: 'a1', clinicId: 'c', patientId: 'p', channel: 'whatsapp', leadMinutes: 120, sendAt: 'x', appointmentStart: APPT }),
      buildReminderJob({ appointmentId: 'a1', clinicId: 'c', patientId: 'p', channel: 'email', leadMinutes: 120, sendAt: 'x', appointmentStart: APPT }),
      buildReminderJob({ appointmentId: 'a2', clinicId: 'c', patientId: 'p', channel: 'whatsapp', leadMinutes: 120, sendAt: 'x', appointmentStart: APPT }),
    ];
    const fresh = dedupeReminders(existing, candidates);
    expect(fresh).toHaveLength(2);
    expect(fresh.map((c) => c.payload.appointment_id)).toEqual(['a1', 'a2']);
  });

  it('keeps all when no existing jobs', () => {
    const candidates = [
      buildReminderJob({ appointmentId: 'a1', clinicId: 'c', patientId: 'p', channel: 'email', leadMinutes: 60, sendAt: 'x', appointmentStart: APPT }),
    ];
    expect(dedupeReminders([], candidates)).toHaveLength(1);
  });
});

describe('isReminderDue', () => {
  it('true when scheduled at or before now', () => {
    expect(isReminderDue('2026-08-01T00:00:00.000Z', '2026-08-02T00:00:00.000Z')).toBe(true);
    expect(isReminderDue('2026-08-02T00:00:00.000Z', '2026-08-02T00:00:00.000Z')).toBe(true);
  });

  it('false when scheduled in the future', () => {
    expect(isReminderDue('2026-08-03T00:00:00.000Z', '2026-08-02T00:00:00.000Z')).toBe(false);
  });
});
