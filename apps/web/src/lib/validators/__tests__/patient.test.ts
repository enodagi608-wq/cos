import { describe, it, expect } from 'vitest';
import { patientSchema, patientUpdateSchema, patientMergeSchema } from '../patient';

describe('patientSchema', () => {
  it('accepts valid patient', () => {
    const result = patientSchema.safeParse({
      name: 'John Doe',
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty name', () => {
    const result = patientSchema.safeParse({ name: '' });
    expect(result.success).toBe(false);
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

  it('accepts birth_date in YYYY-MM-DD', () => {
    const result = patientSchema.safeParse({
      name: 'John',
      birth_date: '1990-01-15',
    });
    expect(result.success).toBe(true);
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

  it('rejects too many tags', () => {
    const result = patientSchema.safeParse({
      name: 'John',
      tags: Array.from({ length: 21 }, (_, i) => `tag-${i}`),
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
});

describe('patientMergeSchema', () => {
  it('accepts valid merge request', () => {
    const result = patientMergeSchema.safeParse({
      source_id: '550e8400-e29b-41d4-a716-446655440000',
      target_id: '550e8400-e29b-41d4-a716-446655440001',
    });
    expect(result.success).toBe(true);
  });

  it('rejects merging patient with itself', () => {
    const id = '550e8400-e29b-41d4-a716-446655440000';
    const result = patientMergeSchema.safeParse({
      source_id: id,
      target_id: id,
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid UUID', () => {
    const result = patientMergeSchema.safeParse({
      source_id: 'bad',
      target_id: '550e8400-e29b-41d4-a716-446655440001',
    });
    expect(result.success).toBe(false);
  });
});
