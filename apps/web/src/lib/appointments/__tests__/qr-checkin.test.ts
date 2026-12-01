import { describe, expect, it } from 'vitest';
import { parseQrCheckinPayload } from '../qr-checkin';

describe('parseQrCheckinPayload', () => {
  it('extracts confirmation token from full confirmation URLs and relative paths', () => {
    expect(
      parseQrCheckinPayload('https://cos.nilelink.app/booking/confirmed?token=confirm_tok_123456'),
    ).toEqual({
      type: 'token',
      value: 'confirm_tok_123456',
    });

    expect(
      parseQrCheckinPayload('/ar/booking/confirmed?t=short_param_token_99'),
    ).toEqual({
      type: 'token',
      value: 'short_param_token_99',
    });
  });

  it('extracts token, appointment_number, or UUID from JSON payloads', () => {
    expect(
      parseQrCheckinPayload(JSON.stringify({ token: 'json_token_987654321' })),
    ).toEqual({
      type: 'token',
      value: 'json_token_987654321',
    });

    expect(
      parseQrCheckinPayload(JSON.stringify({ appointment_number: 'apt-2026-0042' })),
    ).toEqual({
      type: 'appointment_number',
      value: 'APT-2026-0042',
    });

    expect(
      parseQrCheckinPayload(JSON.stringify({ id: '44000000-0000-4000-8000-000000000001' })),
    ).toEqual({
      type: 'id',
      value: '44000000-0000-4000-8000-000000000001',
    });
  });

  it('recognizes raw appointment numbers, UUIDs, and confirmation tokens', () => {
    expect(parseQrCheckinPayload('apt-2026-000123')).toEqual({
      type: 'appointment_number',
      value: 'APT-2026-000123',
    });

    expect(parseQrCheckinPayload('44000000-0000-4000-8000-000000000009')).toEqual({
      type: 'id',
      value: '44000000-0000-4000-8000-000000000009',
    });

    expect(parseQrCheckinPayload('tok_direct_confirmation_abcdef')).toEqual({
      type: 'token',
      value: 'tok_direct_confirmation_abcdef',
    });
  });

  it('rejects empty, whitespace-containing text, or overly short invalid payloads', () => {
    expect(parseQrCheckinPayload('')).toBeNull();
    expect(parseQrCheckinPayload('   ')).toBeNull();
    expect(parseQrCheckinPayload('hello world')).toBeNull();
    expect(parseQrCheckinPayload('abc')).toBeNull();
  });
});
