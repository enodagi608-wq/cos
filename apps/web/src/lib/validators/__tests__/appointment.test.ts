import { describe, it, expect } from 'vitest';
import {
  createAppointmentSchema,
  updateAppointmentSchema,
  isValidTransition,
  appointmentQuerySchema,
  slotQuerySchema,
  waitlistSchema,
} from '../appointment';

describe('createAppointmentSchema', () => {
  it('accepts valid appointment', () => {
    const result = createAppointmentSchema.safeParse({
      doctor_id: '550e8400-e29b-41d4-a716-446655440000',
      patient_id: '550e8400-e29b-41d4-a716-446655440001',
      service_id: '550e8400-e29b-41d4-a716-446655440002',
      start_time: '2026-07-30T09:00:00.000Z',
      end_time: '2026-07-30T09:30:00.000Z',
    });
    expect(result.success).toBe(true);
  });

  it('rejects end_time before start_time', () => {
    const result = createAppointmentSchema.safeParse({
      doctor_id: '550e8400-e29b-41d4-a716-446655440000',
      patient_id: '550e8400-e29b-41d4-a716-446655440001',
      service_id: '550e8400-e29b-41d4-a716-446655440002',
      start_time: '2026-07-30T10:00:00.000Z',
      end_time: '2026-07-30T09:00:00.000Z',
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid UUIDs', () => {
    const result = createAppointmentSchema.safeParse({
      doctor_id: 'not-a-uuid',
      patient_id: '550e8400-e29b-41d4-a716-446655440001',
      service_id: '550e8400-e29b-41d4-a716-446655440002',
      start_time: '2026-07-30T09:00:00.000Z',
      end_time: '2026-07-30T09:30:00.000Z',
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid datetime format', () => {
    const result = createAppointmentSchema.safeParse({
      doctor_id: '550e8400-e29b-41d4-a716-446655440000',
      patient_id: '550e8400-e29b-41d4-a716-446655440001',
      service_id: '550e8400-e29b-41d4-a716-446655440002',
      start_time: '2026-07-30',
      end_time: '2026-07-30T09:30:00.000Z',
    });
    expect(result.success).toBe(false);
  });

  it('defaults source to reception', () => {
    const result = createAppointmentSchema.safeParse({
      doctor_id: '550e8400-e29b-41d4-a716-446655440000',
      patient_id: '550e8400-e29b-41d4-a716-446655440001',
      service_id: '550e8400-e29b-41d4-a716-446655440002',
      start_time: '2026-07-30T09:00:00.000Z',
      end_time: '2026-07-30T09:30:00.000Z',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.source).toBe('reception');
    }
  });
});

describe('updateAppointmentSchema', () => {
  it('accepts partial update', () => {
    const result = updateAppointmentSchema.safeParse({ notes: 'Updated notes' });
    expect(result.success).toBe(true);
  });

  it('accepts status update', () => {
    const result = updateAppointmentSchema.safeParse({ status: 'completed' });
    expect(result.success).toBe(true);
  });

  it('rejects invalid status', () => {
    const result = updateAppointmentSchema.safeParse({ status: 'unknown' });
    expect(result.success).toBe(false);
  });
});

describe('isValidTransition', () => {
  it('allows pending -> confirmed', () => {
    expect(isValidTransition('pending', 'confirmed')).toBe(true);
  });

  it('allows confirmed -> checked_in', () => {
    expect(isValidTransition('confirmed', 'checked_in')).toBe(true);
  });

  it('allows waiting -> in_progress', () => {
    expect(isValidTransition('waiting', 'in_progress')).toBe(true);
  });

  it('allows in_progress -> completed', () => {
    expect(isValidTransition('in_progress', 'completed')).toBe(true);
  });

  it('allows any status -> cancelled', () => {
    expect(isValidTransition('draft', 'cancelled')).toBe(true);
    expect(isValidTransition('pending', 'cancelled')).toBe(true);
    expect(isValidTransition('confirmed', 'cancelled')).toBe(true);
    expect(isValidTransition('checked_in', 'cancelled')).toBe(true);
    expect(isValidTransition('waiting', 'cancelled')).toBe(true);
    expect(isValidTransition('in_progress', 'cancelled')).toBe(true);
  });

  it('disallows completed -> any status', () => {
    expect(isValidTransition('completed', 'cancelled')).toBe(false);
    expect(isValidTransition('completed', 'pending')).toBe(false);
  });

  it('disallows cancelled -> any status', () => {
    expect(isValidTransition('cancelled', 'pending')).toBe(false);
  });

  it('disallows no_show -> any status', () => {
    expect(isValidTransition('no_show', 'pending')).toBe(false);
  });

  it('allows confirmed -> rescheduled -> pending', () => {
    expect(isValidTransition('confirmed', 'rescheduled')).toBe(true);
    expect(isValidTransition('rescheduled', 'pending')).toBe(true);
    expect(isValidTransition('rescheduled', 'confirmed')).toBe(true);
  });

  it('disallows draft -> completed', () => {
    expect(isValidTransition('draft', 'completed')).toBe(false);
  });

  it('disallows unknown -> unknown', () => {
    expect(isValidTransition('unknown' as never, 'unknown' as never)).toBe(false);
  });
});

describe('appointmentQuerySchema', () => {
  it('sets default page and page_size', () => {
    const result = appointmentQuerySchema.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.page).toBe(1);
      expect(result.data.page_size).toBe(20);
    }
  });

  it('accepts coerce string numbers', () => {
    const result = appointmentQuerySchema.safeParse({ page: '2', page_size: '50' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.page).toBe(2);
      expect(result.data.page_size).toBe(50);
    }
  });

  it('validates UUID filters', () => {
    const result = appointmentQuerySchema.safeParse({ doctor_id: 'not-a-uuid' });
    expect(result.success).toBe(false);
  });
});

describe('slotQuerySchema', () => {
  it('accepts valid slot query', () => {
    const result = slotQuerySchema.safeParse({
      doctor_id: '550e8400-e29b-41d4-a716-446655440000',
      date: '2026-07-30',
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid date format', () => {
    const result = slotQuerySchema.safeParse({
      doctor_id: '550e8400-e29b-41d4-a716-446655440000',
      date: '07-30-2026',
    });
    expect(result.success).toBe(false);
  });

  it('accepts optional service_id', () => {
    const result = slotQuerySchema.safeParse({
      doctor_id: '550e8400-e29b-41d4-a716-446655440000',
      date: '2026-07-30',
      service_id: '550e8400-e29b-41d4-a716-446655440001',
    });
    expect(result.success).toBe(true);
  });
});

describe('waitlistSchema', () => {
  it('accepts valid waitlist entry', () => {
    const result = waitlistSchema.safeParse({
      doctor_id: '550e8400-e29b-41d4-a716-446655440000',
      patient_id: '550e8400-e29b-41d4-a716-446655440001',
      service_id: '550e8400-e29b-41d4-a716-446655440002',
      requested_date: '2026-07-30',
    });
    expect(result.success).toBe(true);
  });

  it('defaults priority to normal', () => {
    const result = waitlistSchema.safeParse({
      doctor_id: '550e8400-e29b-41d4-a716-446655440000',
      patient_id: '550e8400-e29b-41d4-a716-446655440001',
      service_id: '550e8400-e29b-41d4-a716-446655440002',
      requested_date: '2026-07-30',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.priority).toBe('normal');
    }
  });

  it('rejects invalid priority', () => {
    const result = waitlistSchema.safeParse({
      doctor_id: '550e8400-e29b-41d4-a716-446655440000',
      patient_id: '550e8400-e29b-41d4-a716-446655440001',
      service_id: '550e8400-e29b-41d4-a716-446655440002',
      requested_date: '2026-07-30',
      priority: 'urgent',
    });
    expect(result.success).toBe(false);
  });
});
