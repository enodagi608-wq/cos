import { describe, it, expect } from 'vitest';
import { templateSchema, templateUpdateSchema, whatsappConfigSchema } from '../template';

describe('templateSchema', () => {
  it('accepts valid template', () => {
    const result = templateSchema.safeParse({
      code: 'appointment_confirmation',
      channel: 'email',
      subject: 'Hello {{patient_name}}',
      body: 'Dear {{patient_name}}',
      variables: ['patient_name'],
      is_active: true,
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid code characters', () => {
    const result = templateSchema.safeParse({ code: 'Bad Code!', channel: 'email', body: 'x' });
    expect(result.success).toBe(false);
  });

  it('rejects empty body', () => {
    const result = templateSchema.safeParse({ code: 'ok_code', channel: 'email', body: '' });
    expect(result.success).toBe(false);
  });

  it('rejects invalid channel', () => {
    const result = templateSchema.safeParse({ code: 'ok_code', channel: 'fax', body: 'x' });
    expect(result.success).toBe(false);
  });

  it('defaults variables and is_active', () => {
    const parsed = templateSchema.parse({ code: 'ok_code', channel: 'sms', body: 'x' });
    expect(parsed.variables).toEqual([]);
    expect(parsed.is_active).toBe(true);
  });

  it('rejects subject longer than 200 chars', () => {
    const result = templateSchema.safeParse({ code: 'ok_code', channel: 'email', body: 'x', subject: 'a'.repeat(201) });
    expect(result.success).toBe(false);
  });
});

describe('templateUpdateSchema', () => {
  it('requires id', () => {
    const result = templateUpdateSchema.safeParse({ code: 'new_code' });
    expect(result.success).toBe(false);
  });

  it('accepts partial update with id', () => {
    const result = templateUpdateSchema.safeParse({ id: '00000000-0000-0000-0000-000000000001', body: 'new body' });
    expect(result.success).toBe(true);
  });
});

describe('whatsappConfigSchema', () => {
  it('accepts valid config', () => {
    const result = whatsappConfigSchema.safeParse({
      phone_number_id: '123',
      business_account_id: 'abc',
      api_key: 'secret',
      is_active: true,
    });
    expect(result.success).toBe(true);
  });

  it('defaults is_active to false', () => {
    const parsed = whatsappConfigSchema.parse({});
    expect(parsed.is_active).toBe(false);
  });
});
