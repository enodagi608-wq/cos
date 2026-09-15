import { describe, it, expect } from 'vitest';
import { clinicSettingsSchema, bulkWorkingHoursSchema, holidaySchema } from '@/lib/validators/clinic';
import { doctorSchema } from '@/lib/validators/doctor';
import { patientSchema, patientSearchSchema } from '@/lib/validators/patient';

describe('Clinic API Validation', () => {
  it('validates clinic settings update', () => {
    const payload = {
      name: 'Updated Clinic',
      timezone: 'America/New_York',
      currency: 'USD',
      language: 'en',
      slot_interval_minutes: 30,
      cancellation_window_minutes: 60,
    };
    expect(clinicSettingsSchema.safeParse(payload).success).toBe(true);
  });

  it('rejects invalid slot_interval_minutes', () => {
    const payload = {
      name: 'Clinic',
      timezone: 'UTC',
      currency: 'USD',
      language: 'en',
      slot_interval_minutes: 3,
    };
    expect(clinicSettingsSchema.safeParse(payload).success).toBe(false);
  });

  it('rejects invalid cancellation_window_minutes', () => {
    const payload = {
      name: 'Clinic',
      timezone: 'UTC',
      currency: 'USD',
      language: 'en',
      cancellation_window_minutes: 2000,
    };
    expect(clinicSettingsSchema.safeParse(payload).success).toBe(false);
  });

  it('validates working hours for all days', () => {
    const days = Array.from({ length: 7 }, (_, i) => ({
      day_of_week: i,
      start_time: '09:00',
      end_time: '17:00',
      is_active: true,
    }));
    expect(bulkWorkingHoursSchema.safeParse({ workingHours: days }).success).toBe(true);
  });

  it('validates holiday creation', () => {
    expect(holidaySchema.safeParse({ name: 'New Year', date: '2025-01-01', is_recurring: true }).success).toBe(true);
  });
});

describe('Doctor API Validation', () => {
  it('validates doctor creation payload', () => {
    const payload = {
      name: 'Dr. Smith',
      color: '#10B981',
      max_daily_appointments: 20,
      before_buffer_minutes: 10,
      after_buffer_minutes: 10,
      booking_visibility: 'visible',
      online_booking_enabled: true,
      status: 'active',
    };
    expect(doctorSchema.safeParse(payload).success).toBe(true);
  });
});

describe('Patient API Validation', () => {
  it('validates patient creation payload', () => {
    const payload = {
      name: 'Alice Johnson',
      email: 'alice@example.com',
      phone: '+1234567890',
      gender: 'female',
      language: 'en',
      consent_for_treatment: true,
    };
    expect(patientSchema.safeParse(payload).success).toBe(true);
  });

  it('validates patient search params', () => {
    const payload = { q: 'Ali', status: 'active', page: 1, page_size: 20 };
    expect(patientSearchSchema.safeParse(payload).success).toBe(true);
  });
});
