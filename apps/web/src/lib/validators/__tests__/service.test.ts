import { describe, it, expect } from 'vitest';
import { serviceCategorySchema, serviceSchema } from '../service';

describe('serviceCategorySchema', () => {
  it('accepts valid category', () => {
    const result = serviceCategorySchema.safeParse({
      name: 'Consultation',
      name_ar: 'استشارة',
    });
    expect(result.success).toBe(true);
  });

  it('rejects missing name', () => {
    const result = serviceCategorySchema.safeParse({
      name: '',
      name_ar: 'استشارة',
    });
    expect(result.success).toBe(false);
  });

  it('rejects missing Arabic name', () => {
    const result = serviceCategorySchema.safeParse({
      name: 'Consultation',
      name_ar: '',
    });
    expect(result.success).toBe(false);
  });

  it('sets defaults', () => {
    const result = serviceCategorySchema.safeParse({
      name: 'Test',
      name_ar: 'اختبار',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.color).toBe('#6B7280');
      expect(result.data.sort_order).toBe(0);
    }
  });
});

describe('serviceSchema', () => {
  it('accepts valid service', () => {
    const result = serviceSchema.safeParse({
      name: 'General Checkup',
      name_ar: 'فحص عام',
      duration_minutes: 30,
      price: 150,
    });
    expect(result.success).toBe(true);
  });

  it('rejects duration less than 1', () => {
    const result = serviceSchema.safeParse({
      name: 'Test',
      name_ar: 'اختبار',
      duration_minutes: 0,
      price: 100,
    });
    expect(result.success).toBe(false);
  });

  it('rejects negative price', () => {
    const result = serviceSchema.safeParse({
      name: 'Test',
      name_ar: 'اختبار',
      duration_minutes: 30,
      price: -1,
    });
    expect(result.success).toBe(false);
  });

  it('rejects tax over 100', () => {
    const result = serviceSchema.safeParse({
      name: 'Test',
      name_ar: 'اختبار',
      duration_minutes: 30,
      price: 100,
      tax_percent: 101,
    });
    expect(result.success).toBe(false);
  });

  it('sets defaults', () => {
    const result = serviceSchema.safeParse({
      name: 'Test',
      name_ar: 'اختبار',
      duration_minutes: 30,
      price: 100,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.is_active).toBe(true);
      expect(result.data.booking_visibility).toBe('visible');
      expect(result.data.requires_consent).toBe(false);
      expect(result.data.color).toBe('#3B82F6');
    }
  });
});
