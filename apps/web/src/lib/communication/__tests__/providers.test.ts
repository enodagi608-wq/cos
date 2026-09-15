import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  renderTemplate,
  renderTemplateStrict,
  extractVariables,
  sendViaChannel,
  fallbackChainFor,
  isProviderConfigured,
} from '@cos/communication';

describe('renderTemplate', () => {
  it('replaces variables with values', () => {
    expect(renderTemplate('Hello {{patient_name}} at {{clinic_name}}', { patient_name: 'Ahmed', clinic_name: 'Clinic' })).toBe(
      'Hello Ahmed at Clinic',
    );
  });

  it('leaves unknown variables intact', () => {
    expect(renderTemplate('Hi {{patient_name}}', {})).toBe('Hi {{patient_name}}');
  });

  it('handles whitespace inside braces', () => {
    expect(renderTemplate('{{ patient_name }}', { patient_name: 'Sara' })).toBe('Sara');
  });

  it('handles numeric values', () => {
    expect(renderTemplate('Room {{room_number}}', { room_number: 5 })).toBe('Room 5');
  });

  it('supports dotted variable names', () => {
    expect(renderTemplate('{{patient.name}}', { 'patient.name': 'Ali' })).toBe('Ali');
  });
});

describe('renderTemplateStrict', () => {
  it('reports missing variables', () => {
    const { rendered, missing } = renderTemplateStrict('Hi {{a}} and {{b}}', { a: '1' });
    expect(rendered).toBe('Hi 1 and {{b}}');
    expect(missing).toEqual(['b']);
  });

  it('returns empty missing list when complete', () => {
    const { missing } = renderTemplateStrict('{{a}}{{b}}', { a: '1', b: '2' });
    expect(missing).toEqual([]);
  });
});

describe('extractVariables', () => {
  it('extracts unique variable names in order of appearance', () => {
    expect(extractVariables('{{a}} {{b}} {{a}} {{c}}')).toEqual(['a', 'b', 'c']);
  });

  it('returns empty array for no variables', () => {
    expect(extractVariables('plain text')).toEqual([]);
  });
});

describe('fallbackChainFor', () => {
  it('returns email chain', () => {
    expect(fallbackChainFor('email')).toEqual(['resend', 'console']);
  });
  it('returns sms chain', () => {
    expect(fallbackChainFor('sms')).toEqual(['twilio', 'console']);
  });
  it('returns whatsapp chain', () => {
    expect(fallbackChainFor('whatsapp')).toEqual(['meta', 'console']);
  });
  it('falls back to console for unknown channels', () => {
    expect(fallbackChainFor('push')).toEqual(['console']);
  });
});

describe('isProviderConfigured', () => {
  it('detects resend config', () => {
    expect(isProviderConfigured('resend', { apiKey: 'k', from: 'a@b.c' })).toBe(true);
    expect(isProviderConfigured('resend', { apiKey: 'k' })).toBe(false);
    expect(isProviderConfigured('resend', {})).toBe(false);
  });

  it('detects twilio config', () => {
    expect(isProviderConfigured('twilio', { accountSid: 's', authToken: 't', fromNumber: '+1' })).toBe(true);
    expect(isProviderConfigured('twilio', { accountSid: 's' })).toBe(false);
  });

  it('detects meta config', () => {
    expect(isProviderConfigured('meta', { accessToken: 't', phoneNumberId: 'p' })).toBe(true);
    expect(isProviderConfigured('meta', { accessToken: 't' })).toBe(false);
  });

  it('console is always configured', () => {
    expect(isProviderConfigured('console', {})).toBe(true);
  });
});

describe('sendViaChannel', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('fails gracefully when provider is not configured (no crash)', async () => {
    const result = await sendViaChannel('email', { to: 'a@b.c', body: 'hello' }, { resend: {} });
    // resend fails (not configured) → console fallback succeeds
    expect(result.success).toBe(true);
    expect(result.provider).toBe('console');
    expect(result.attempts).toHaveLength(2);
    expect(result.attempts[0]).toEqual({ provider: 'resend', success: false, error: expect.stringContaining('not configured') });
    expect(result.attempts[1]).toEqual({ provider: 'console', success: true });
  });

  it('falls back to console when configured provider fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => 'unauthorized',
    }));
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const result = await sendViaChannel(
      'sms',
      { to: '+15550000000', body: 'test' },
      { twilio: { accountSid: 'sid', authToken: 'tok', fromNumber: '+15551111111' } },
    );
    expect(result.success).toBe(true);
    expect(result.provider).toBe('console');
    expect(result.attempts).toEqual([
      { provider: 'twilio', success: false, error: expect.stringContaining('401') },
      { provider: 'console', success: true },
    ]);
    info.mockRestore();
  });

  it('returns provider message id on success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'resend-123' }),
    }));
    const result = await sendViaChannel(
      'email',
      { to: 'a@b.c', subject: 'S', body: 'hello' },
      { resend: { apiKey: 'k', from: 'noreply@cos.dev' } },
    );
    expect(result.success).toBe(true);
    expect(result.provider).toBe('resend');
    expect(result.providerMessageId).toBe('resend-123');
  });

  it('uses meta template send when templateId provided', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ messages: [{ id: 'wa-1' }] }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const result = await sendViaChannel(
      'whatsapp',
      { to: '+15550000000', body: 'x', templateId: 'appointment_reminder|en' },
      { meta: { accessToken: 'tok', phoneNumberId: 'pnid' } },
    );
    expect(result.success).toBe(true);
    expect(result.providerMessageId).toBe('wa-1');
    const body = JSON.parse((fetchMock.mock.calls[0]?.[1] as RequestInit).body as string) as Record<string, unknown>;
    expect(body.type).toBe('template');
    expect((body.template as Record<string, unknown>).name).toBe('appointment_reminder');
  });
});
