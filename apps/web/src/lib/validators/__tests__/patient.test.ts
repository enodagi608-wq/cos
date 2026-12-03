import { describe, it, expect } from 'vitest';
import {
  patientSchema,
  patientUpdateSchema,
  patientSearchSchema,
  patientMergeSchema,
} from '../patient';

describe('patientSchema', () => {
  it('accepts valid patient', () => {
    const result = patientSchema.safeParse({
      name: 'John Doe',
    });
    expect(result.success).toBe(true);
  });

  it('accepts full Lebanese patient profile with optional empty strings', () => {
    const result = patientSchema.safeParse({
      name: 'Layla Khoury',
      email: '',
      phone: '+961 3 555 123',
      national_id: 'LB-998877',
      insurance_number: 'INS-2026-01',
      birth_date: '1992-05-14',
      gender: 'female',
      nationality: 'Lebanese',
      language: 'en',
      preferred_communication: 'whatsapp',
      address: 'Hamra Main St, Building 12',
      city: 'Beirut',
      country: 'Lebanon',
      notes: 'Prefers morning appointments',
      tags: ['vip', 'cardiology'],
      emergency_contact_name: 'Karim Khoury',
      emergency_contact_phone: '+961 70 111 222',
      emergency_contact_relation: 'Brother',
      consent_for_treatment: true,
      consent_for_data_processing: true,
      privacy_opt_out_marketing: false,
      status: 'active',
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty name or name exceeding 200 chars', () => {
    expect(patientSchema.safeParse({ name: '' }).success).toBe(false);
    expect(patientSchema.safeParse({ name: 'a'.repeat(201) }).success).toBe(false);
  });

  it('rejects invalid email', () => {
    const result = patientSchema.safeParse({
      name: 'John',
      email: 'bad',
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid gender', () => {
    const result = patientSchema.safeParse({
      name: 'John',
      gender: 'unknown',
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid language', () => {
    const result = patientSchema.safeParse({
      name: 'John',
      language: 'fr',
    });
    expect(result.success).toBe(false);
  });

  it('rejects unsupported preferred_communication channel', () => {
    const result = patientSchema.safeParse({
      name: 'John',
      preferred_communication: 'telegram',
    });
    expect(result.success).toBe(false);
  });

  it('accepts birth_date in YYYY-MM-DD or empty string', () => {
    expect(patientSchema.safeParse({ name: 'John', birth_date: '1990-01-15' }).success).toBe(true);
    expect(patientSchema.safeParse({ name: 'John', birth_date: '' }).success).toBe(true);
  });

  it('rejects bad date format', () => {
    const result = patientSchema.safeParse({
      name: 'John',
      birth_date: '01-15-1990',
    });
    expect(result.success).toBe(false);
  });

  it('sets defaults', () => {
    const result = patientSchema.safeParse({ name: 'John' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.gender).toBe('unspecified');
      expect(result.data.language).toBe('ar');
      expect(result.data.preferred_communication).toBe('phone');
      expect(result.data.status).toBe('active');
      expect(result.data.tags).toEqual([]);
      expect(result.data.consent_for_treatment).toBe(false);
      expect(result.data.privacy_opt_out_marketing).toBe(false);
    }
  });

  it('rejects too many tags or oversized tag strings', () => {
    expect(
      patientSchema.safeParse({
        name: 'John',
        tags: Array.from({ length: 21 }, (_, i) => `tag-${i}`),
      }).success,
    ).toBe(false);

    expect(
      patientSchema.safeParse({
        name: 'John',
        tags: ['t'.repeat(51)],
      }).success,
    ).toBe(false);
  });

  it('rejects notes exceeding 2000 characters', () => {
    const result = patientSchema.safeParse({
      name: 'John',
      notes: 'n'.repeat(2001),
    });
    expect(result.success).toBe(false);
  });
});

describe('patientUpdateSchema', () => {
  it('accepts partial update', () => {
    const result = patientUpdateSchema.safeParse({ phone: '123456789' });
    expect(result.success).toBe(true);
  });

  it('accepts empty object', () => {
    const result = patientUpdateSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it('rejects invalid partial fields', () => {
    expect(patientUpdateSchema.safeParse({ email: 'invalid' }).success).toBe(false);
    expect(patientUpdateSchema.safeParse({ birth_date: '2026/01/01' }).success).toBe(false);
    expect(patientUpdateSchema.safeParse({ status: 'deleted' }).success).toBe(false);
  });
});

describe('patientSearchSchema', () => {
  it('accepts valid search query and applies defaults', () => {
    const result = patientSearchSchema.safeParse({ q: 'beirut' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.status).toBe('active');
      expect(result.data.page).toBe(1);
      expect(result.data.page_size).toBe(20);
    }
  });

  it('coerces string pagination parameters', () => {
    const result = patientSearchSchema.safeParse({
      q: 'khoury',
      status: 'all',
      page: '3',
      page_size: '50',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.page).toBe(3);
      expect(result.data.page_size).toBe(50);
    }
  });

  it('rejects empty query, invalid status, or out-of-range page_size', () => {
    expect(patientSearchSchema.safeParse({ q: '' }).success).toBe(false);
    expect(patientSearchSchema.safeParse({ q: 'abc', status: 'archived' }).success).toBe(false);
    expect(patientSearchSchema.safeParse({ q: 'abc', page: 0 }).success).toBe(false);
    expect(patientSearchSchema.safeParse({ q: 'abc', page_size: 101 }).success).toBe(false);
  });
});

describe('patientMergeSchema', () => {
  it('accepts valid merge request', () => {
    const result = patientMergeSchema.safeParse({
      source_id: '550e8400-e29b-41d4-a716-446655440000',
      target_id: '550e8400-e29b-41d4-a716-446655440001',
    });
    expect(result.success).toBe(true);
  });

  it('rejects merging patient with itself with explicit error message', () => {
    const id = '550e8400-e29b-41d4-a716-446655440000';
    const result = patientMergeSchema.safeParse({
      source_id: id,
      target_id: id,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe('Cannot merge a patient with itself');
    }
  });

  it('rejects invalid UUID', () => {
    const result = patientMergeSchema.safeParse({
      source_id: 'bad',
      target_id: '550e8400-e29b-41d4-a716-446655440001',
    });
    expect(result.success).toBe(false);
  });
});

