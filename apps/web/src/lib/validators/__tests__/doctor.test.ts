import { describe, it, expect } from 'vitest';
import { doctorSchema, doctorUpdateSchema, doctorWorkingHoursSchema, doctorServiceAssignmentSchema } from '../doctor';

describe('doctorSchema', () => {
  it('accepts valid doctor', () => {
    const result = doctorSchema.safeParse({
      name: 'Dr. Ahmed',
      color: '#2563EB',
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty name', () => {
    const result = doctorSchema.safeParse({
      name: '',
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid color', () => {
    const result = doctorSchema.safeParse({
      name: 'Dr. Ahmed',
      color: 'blue',
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid email', () => {
    const result = doctorSchema.safeParse({
      name: 'Dr. Ahmed',
      email: 'invalid',
    });
    expect(result.success).toBe(false);
  });

  it('sets defaults for optional fields', () => {
    const result = doctorSchema.safeParse({ name: 'Dr. Ahmed' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.color).toBe('#2563EB');
      expect(result.data.status).toBe('active');
      expect(result.data.booking_visibility).toBe('visible');
      expect(result.data.online_booking_enabled).toBe(true);
      expect(result.data.max_daily_appointments).toBe(30);
    }
  });

  it('rejects negative buffers', () => {
    const result = doctorSchema.safeParse({
      name: 'Dr. Ahmed',
      before_buffer_minutes: -1,
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid status', () => {
    const result = doctorSchema.safeParse({
      name: 'Dr. Ahmed',
      status: 'deleted',
    });
    expect(result.success).toBe(false);
  });
});

describe('doctorUpdateSchema', () => {
  it('accepts partial update', () => {
    const result = doctorUpdateSchema.safeParse({ name: 'Updated Name' });
    expect(result.success).toBe(true);
  });

  it('accepts empty object', () => {
    const result = doctorUpdateSchema.safeParse({});
    expect(result.success).toBe(true);
  });
});

describe('doctorWorkingHoursSchema', () => {
  it('accepts valid hours', () => {
    const result = doctorWorkingHoursSchema.safeParse({
      day_of_week: 0,
      start_time: '08:00',
      end_time: '16:00',
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid time format', () => {
    const result = doctorWorkingHoursSchema.safeParse({
      day_of_week: 0,
      start_time: '8am',
      end_time: '4pm',
    });
    expect(result.success).toBe(false);
  });
});

describe('doctorServiceAssignmentSchema', () => {
  it('accepts valid assignment', () => {
    const result = doctorServiceAssignmentSchema.safeParse({
      service_id: '550e8400-e29b-41d4-a716-446655440000',
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid UUID', () => {
    const result = doctorServiceAssignmentSchema.safeParse({
      service_id: 'not-a-uuid',
    });
    expect(result.success).toBe(false);
  });

  it('rejects negative price', () => {
    const result = doctorServiceAssignmentSchema.safeParse({
      service_id: '550e8400-e29b-41d4-a716-446655440000',
      price: -10,
    });
    expect(result.success).toBe(false);
  });
});
