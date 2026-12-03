import { describe, it, expect } from 'vitest';
import {
  publicSlotsSchema,
  publicPatientInfoSchema,
  publicBookingSchema,
  publicWaitlistSchema,
  publicReviewSchema,
  publicSearchSchema,
  bookingEventSchema,
  patientSignupSchema,
  patientLoginSchema,
  patientPreferencesSchema,
  patientRescheduleSchema,
  patientCancelSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from '../public-booking';

const UUID = '550e8400-e29b-41d4-a716-446655440000';
const UUID2 = '550e8400-e29b-41d4-a716-446655440001';
const UUID3 = '550e8400-e29b-41d4-a716-446655440002';

describe('publicSlotsSchema', () => {
  it('accepts valid slot query', () => {
    const result = publicSlotsSchema.safeParse({
      clinic_slug: 'hope-clinic',
      doctor_id: UUID,
      service_id: UUID2,
      date: '2026-08-10',
    });
    expect(result.success).toBe(true);
  });

  it('rejects malformed date', () => {
    const result = publicSlotsSchema.safeParse({
      clinic_slug: 'hope-clinic',
      doctor_id: UUID,
      service_id: UUID2,
      date: '10/08/2026',
    });
    expect(result.success).toBe(false);
  });

  it('rejects non-UUID ids', () => {
    const result = publicSlotsSchema.safeParse({
      clinic_slug: 'hope-clinic',
      doctor_id: 'nope',
      service_id: UUID2,
      date: '2026-08-10',
    });
    expect(result.success).toBe(false);
  });
});

describe('publicPatientInfoSchema', () => {
  it('accepts valid patient info without email', () => {
    const result = publicPatientInfoSchema.safeParse({
      first_name: 'Sara',
      last_name: 'Ali',
      phone: '+966501234567',
      email: '',
      consent_for_treatment: true,
      consent_for_data_processing: true,
    });
    expect(result.success).toBe(true);
  });

  it('accepts valid email', () => {
    const result = publicPatientInfoSchema.safeParse({
      first_name: 'Sara',
      last_name: 'Ali',
      phone: '+966501234567',
      email: 'sara@example.com',
      consent_for_treatment: true,
      consent_for_data_processing: true,
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid email', () => {
    const result = publicPatientInfoSchema.safeParse({
      first_name: 'Sara',
      last_name: 'Ali',
      phone: '+966501234567',
      email: 'not-an-email',
      consent_for_treatment: true,
      consent_for_data_processing: true,
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid phone', () => {
    const result = publicPatientInfoSchema.safeParse({
      first_name: 'Sara',
      last_name: 'Ali',
      phone: 'abc',
      email: '',
      consent_for_treatment: true,
      consent_for_data_processing: true,
    });
    expect(result.success).toBe(false);
  });

  it('rejects empty names', () => {
    const result = publicPatientInfoSchema.safeParse({
      first_name: '',
      last_name: 'Ali',
      phone: '+966501234567',
      email: '',
      consent_for_treatment: true,
      consent_for_data_processing: true,
    });
    expect(result.success).toBe(false);
  });

  it('requires explicit treatment and data-processing consent', () => {
    const result = publicPatientInfoSchema.safeParse({
      first_name: 'Sara',
      last_name: 'Ali',
      phone: '+966501234567',
      email: '',
      consent_for_treatment: false,
      consent_for_data_processing: false,
    });
    expect(result.success).toBe(false);
  });
});

describe('publicBookingSchema', () => {
  const valid = {
    clinic_slug: 'hope-clinic',
    doctor_id: UUID,
    service_id: UUID2,
    date: '2026-08-10',
    start_time: '2026-08-10T09:00:00.000Z',
    patient: { first_name: 'Sara', last_name: 'Ali', phone: '+966501234567', email: '', consent_for_treatment: true, consent_for_data_processing: true },
    idempotency_key: UUID3,
    source: 'online_booking',
  };

  it('accepts valid booking', () => {
    expect(publicBookingSchema.safeParse(valid).success).toBe(true);
  });

  it('defaults source to online_booking', () => {
    const { idempotency_key, ...rest } = valid;
    const result = publicBookingSchema.safeParse({ ...rest, idempotency_key: idempotency_key });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.source).toBe('online_booking');
  });

  it('rejects non-uuid idempotency key', () => {
    const result = publicBookingSchema.safeParse({ ...valid, idempotency_key: 'not-a-uuid' });
    expect(result.success).toBe(false);
  });

  it('rejects unknown extra fields (strict)', () => {
    const result = publicBookingSchema.safeParse({ ...valid, evil: true });
    expect(result.success).toBe(false);
  });

  it('rejects invalid datetime start_time', () => {
    const result = publicBookingSchema.safeParse({ ...valid, start_time: '2026-08-10 09:00' });
    expect(result.success).toBe(false);
  });
});

describe('publicWaitlistSchema', () => {
  it('accepts valid waitlist entry', () => {
    const result = publicWaitlistSchema.safeParse({
      clinic_slug: 'hope-clinic',
      doctor_id: UUID,
      service_id: UUID2,
      requested_date: '2026-08-10',
      patient: { first_name: 'Sara', last_name: 'Ali', phone: '+966501234567', email: '', consent_for_treatment: true, consent_for_data_processing: true },
      idempotency_key: UUID3,
    });
    expect(result.success).toBe(true);
  });

  it('rejects extra fields', () => {
    const result = publicWaitlistSchema.safeParse({
      clinic_slug: 'hope-clinic',
      doctor_id: UUID,
      service_id: UUID2,
      requested_date: '2026-08-10',
      patient: { first_name: 'Sara', last_name: 'Ali', phone: '+966501234567', email: '', consent_for_treatment: true, consent_for_data_processing: true },
      idempotency_key: UUID3,
      source: 'x',
    });
    expect(result.success).toBe(false);
  });
});

describe('publicReviewSchema', () => {
  it('accepts valid review', () => {
    const result = publicReviewSchema.safeParse({
      clinic_slug: 'hope-clinic',
      appointment_id: UUID,
      rating: 5,
      comment: 'Great service',
    });
    expect(result.success).toBe(true);
  });

  it('rejects rating out of range', () => {
    const result = publicReviewSchema.safeParse({
      clinic_slug: 'hope-clinic',
      appointment_id: UUID,
      rating: 6,
    });
    expect(result.success).toBe(false);
  });

  it('rejects missing appointment_id', () => {
    const result = publicReviewSchema.safeParse({
      clinic_slug: 'hope-clinic',
      rating: 5,
    });
    expect(result.success).toBe(false);
  });
});

describe('publicSearchSchema', () => {
  it('accepts default query', () => {
    const result = publicSearchSchema.safeParse({ q: 'clinic' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.type).toBe('all');
  });

  it('accepts doctor type with location', () => {
    const result = publicSearchSchema.safeParse({ q: 'cardio', type: 'doctor', location: 'Riyadh' });
    expect(result.success).toBe(true);
  });

  it('rejects unknown type', () => {
    const result = publicSearchSchema.safeParse({ q: 'x', type: 'hospital' });
    expect(result.success).toBe(false);
  });

  it('clamps page size', () => {
    const result = publicSearchSchema.safeParse({ q: 'x', page_size: 999 });
    expect(result.success).toBe(false);
  });
});

describe('bookingEventSchema', () => {
  it('accepts known event types', () => {
    for (const event_type of ['wizard_started', 'booking_submitted', 'booking_confirmed', 'waitlist_joined']) {
      const result = bookingEventSchema.safeParse({ clinic_slug: 'hope-clinic', event_type });
      expect(result.success).toBe(true);
    }
  });

  it('rejects unknown event type', () => {
    const result = bookingEventSchema.safeParse({ clinic_slug: 'hope-clinic', event_type: 'evil' });
    expect(result.success).toBe(false);
  });
});

describe('patientSignupSchema', () => {
  it('accepts valid signup', () => {
    const result = patientSignupSchema.safeParse({
      email: 'sara@example.com',
      password: 'password123',
      first_name: 'Sara',
      last_name: 'Ali',
      phone: '+966501234567',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.consent_for_treatment).toBe(false);
      expect(result.data.consent_for_data_processing).toBe(false);
    }
  });

  it('rejects short password', () => {
    const result = patientSignupSchema.safeParse({
      email: 'sara@example.com',
      password: 'short',
      first_name: 'Sara',
      last_name: 'Ali',
      phone: '+966501234567',
    });
    expect(result.success).toBe(false);
  });
});

describe('patientLoginSchema', () => {
  it('accepts valid login', () => {
    expect(patientLoginSchema.safeParse({ email: 'sara@example.com', password: 'password123' }).success).toBe(true);
  });

  it('rejects invalid email', () => {
    expect(patientLoginSchema.safeParse({ email: 'nope', password: 'password123' }).success).toBe(false);
  });
});

describe('patientPreferencesSchema', () => {
  it('accepts valid preferences', () => {
    const result = patientPreferencesSchema.safeParse({
      communication_preferences: { email: true, sms: false, whatsapp: true },
      consent_for_contact: true,
    });
    expect(result.success).toBe(true);
  });

  it('rejects missing consent', () => {
    const result = patientPreferencesSchema.safeParse({
      communication_preferences: { email: true, sms: false, whatsapp: true },
    });
    expect(result.success).toBe(false);
  });
});

describe('patientRescheduleSchema', () => {
  it('accepts valid reschedule', () => {
    const result = patientRescheduleSchema.safeParse({
      date: '2026-08-11',
      start_time: '2026-08-11T10:00:00.000Z',
    });
    expect(result.success).toBe(true);
  });

  it('rejects malformed date', () => {
    const result = patientRescheduleSchema.safeParse({
      date: '2026/08/11',
      start_time: '2026-08-11T10:00:00.000Z',
    });
    expect(result.success).toBe(false);
  });
});

describe('patientCancelSchema', () => {
  it('accepts valid reason', () => {
    expect(patientCancelSchema.safeParse({ reason: 'Emergency at work' }).success).toBe(true);
  });

  it('rejects reason shorter than 2 chars', () => {
    expect(patientCancelSchema.safeParse({ reason: 'a' }).success).toBe(false);
  });
});

describe('patientPreferencesSchema Lebanon geography & strictness', () => {
  it('accepts optional governorate, area, and city fields', () => {
    const result = patientPreferencesSchema.safeParse({
      communication_preferences: { email: true, sms: true, whatsapp: true },
      consent_for_contact: true,
      governorate: 'Mount Lebanon',
      area: 'Metn',
      city: 'Dbayeh',
    });
    expect(result.success).toBe(true);
  });

  it('rejects unknown extra fields', () => {
    const result = patientPreferencesSchema.safeParse({
      communication_preferences: { email: true, sms: true, whatsapp: true },
      consent_for_contact: true,
      role: 'admin',
    });
    expect(result.success).toBe(false);
  });
});

describe('forgotPasswordSchema & resetPasswordSchema', () => {
  it('validates forgotPasswordSchema email and strictness', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'patient@clinic.lb' }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: 'bad' }).success).toBe(false);
    expect(forgotPasswordSchema.safeParse({ email: 'patient@clinic.lb', extra: 1 }).success).toBe(false);
  });

  it('validates resetPasswordSchema min length and token_hash', () => {
    expect(
      resetPasswordSchema.safeParse({ password: 'newpassword123', token_hash: 'hash-abc' }).success,
    ).toBe(true);
    expect(resetPasswordSchema.safeParse({ password: 'short', token_hash: 'hash-abc' }).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ password: 'newpassword123', token_hash: '' }).success).toBe(false);
  });
});

