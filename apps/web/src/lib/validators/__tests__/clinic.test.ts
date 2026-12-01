import { describe, it, expect } from 'vitest';
import { clinicSettingsSchema, workingHoursSchema, bulkWorkingHoursSchema, holidaySchema } from '../clinic';

describe('clinicSettingsSchema', () => {
  it('accepts valid clinic settings', () => {
    const result = clinicSettingsSchema.safeParse({
      name: 'My Clinic',
      timezone: 'Asia/Riyadh',
      currency: 'SAR',
      language: 'ar',
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty name', () => {
    const result = clinicSettingsSchema.safeParse({
      name: '',
      timezone: 'Asia/Riyadh',
      currency: 'SAR',
      language: 'ar',
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid timezone', () => {
    const result = clinicSettingsSchema.safeParse({
      name: 'Clinic',
      timezone: '',
      currency: 'SAR',
      language: 'ar',
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid email', () => {
    const result = clinicSettingsSchema.safeParse({
      name: 'Clinic',
      timezone: 'UTC',
      currency: 'USD',
      language: 'en',
      email: 'not-an-email',
    });
    expect(result.success).toBe(false);
  });

  it('accepts optional fields', () => {
    const result = clinicSettingsSchema.safeParse({
      name: 'Clinic',
      timezone: 'Asia/Beirut',
      currency: 'USD',
      language: 'en',
    });
    expect(result.success).toBe(true);
  });

  it('accepts valid Lebanon GPS coordinates', () => {
    const result = clinicSettingsSchema.safeParse({
      name: 'Beirut Medical Center',
      country: 'Lebanon',
      governorate: 'Beirut',
      area: 'Hamra',
      city: 'Hamra',
      map_lat: 33.8966,
      map_lng: 35.4823,
      timezone: 'Asia/Beirut',
      currency: 'USD',
      language: 'en',
    });
    expect(result.success).toBe(true);
  });

  it('rejects out-of-Lebanon GPS coordinates', () => {
    const result = clinicSettingsSchema.safeParse({
      name: 'Paris Clinic',
      country: 'Lebanon',
      map_lat: 48.8566,
      map_lng: 2.3522,
      timezone: 'Asia/Beirut',
      currency: 'USD',
      language: 'en',
    });
    expect(result.success).toBe(false);
  });

  it('rejects unpaired GPS coordinates (latitude without longitude)', () => {
    const result = clinicSettingsSchema.safeParse({
      name: 'Half Coord Clinic',
      country: 'Lebanon',
      map_lat: 33.8966,
      map_lng: null,
      timezone: 'Asia/Beirut',
      currency: 'USD',
      language: 'en',
    });
    expect(result.success).toBe(false);
  });

  it('rejects non-Lebanon country', () => {
    const result = clinicSettingsSchema.safeParse({
      name: 'Outside Clinic',
      country: 'France',
      timezone: 'Asia/Beirut',
      currency: 'USD',
      language: 'en',
    });
    expect(result.success).toBe(false);
  });
});

describe('workingHoursSchema', () => {
  it('accepts valid working hours', () => {
    const result = workingHoursSchema.safeParse({
      day_of_week: 1,
      start_time: '09:00',
      end_time: '17:00',
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid time format', () => {
    const result = workingHoursSchema.safeParse({
      day_of_week: 1,
      start_time: '9:00',
      end_time: '17:00',
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid day_of_week', () => {
    const result = workingHoursSchema.safeParse({
      day_of_week: 7,
      start_time: '09:00',
      end_time: '17:00',
    });
    expect(result.success).toBe(false);
  });
});

describe('bulkWorkingHoursSchema', () => {
  it('accepts 7 days', () => {
    const days = Array.from({ length: 7 }, (_, i) => ({
      day_of_week: i,
      start_time: '09:00',
      end_time: '17:00',
    }));
    const result = bulkWorkingHoursSchema.safeParse({ workingHours: days });
    expect(result.success).toBe(true);
  });

  it('rejects empty array', () => {
    const result = bulkWorkingHoursSchema.safeParse({ workingHours: [] });
    expect(result.success).toBe(false);
  });
});

describe('holidaySchema', () => {
  it('accepts valid holiday', () => {
    const result = holidaySchema.safeParse({
      name: 'Eid Al-Fitr',
      date: '2025-03-30',
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid date format', () => {
    const result = holidaySchema.safeParse({
      name: 'Holiday',
      date: '03-30-2025',
    });
    expect(result.success).toBe(false);
  });

  it('defaults is_recurring to false', () => {
    const result = holidaySchema.safeParse({
      name: 'Holiday',
      date: '2025-01-01',
    });
    expect(result.success).toBe(true);
    expect(result.data?.is_recurring).toBe(false);
  });
});
