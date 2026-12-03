import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  requireClinicAccess: vi.fn(),
  writeAuditLog: vi.fn(),
  generateContent: vi.fn(),
  enforceQuota: vi.fn(),
  trackUsage: vi.fn(),
}));

vi.mock('@/lib/api/utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/utils')>();
  return {
    ...actual,
    requireClinicAccess: mocks.requireClinicAccess,
  };
});

vi.mock('@/lib/audit', () => ({
  writeAuditLog: mocks.writeAuditLog,
}));

vi.mock('@/lib/billing/enforce', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/billing/enforce')>();
  return {
    ...actual,
    enforceQuota: mocks.enforceQuota,
    trackUsage: mocks.trackUsage,
  };
});

vi.mock('@google/genai', () => ({
  GoogleGenAI: class MockGoogleGenAI {
    models = {
      generateContent: mocks.generateContent,
    };
  },
  ThinkingLevel: {
    LOW: 'LOW',
    MEDIUM: 'MEDIUM',
    HIGH: 'HIGH',
    MINIMAL: 'MINIMAL',
    XHIGH: 'XHIGH',
  },
  Type: {
    OBJECT: 'OBJECT',
    STRING: 'STRING',
    INTEGER: 'INTEGER',
    ARRAY: 'ARRAY',
  },
}));

import { POST } from '../route';
import { __resetRateLimiter } from '@/lib/api/rate-limit';

function buildTriageRequest(
  body: unknown,
  headers: Record<string, string> = {},
): NextRequest {
  return new NextRequest('http://localhost:3000/api/ai/triage', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost:3000',
      ...headers,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('POST /api/ai/triage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetRateLimiter();
    process.env.GEMINI_API_KEY = 'test-gemini-key';
    mocks.requireClinicAccess.mockResolvedValue({
      clinicId: '11111111-1111-4111-8111-111111111111',
      role: 'receptionist',
    });
    mocks.writeAuditLog.mockResolvedValue(undefined);
    mocks.enforceQuota.mockResolvedValue({ limit: 100, used: 0 });
    mocks.trackUsage.mockResolvedValue(undefined);
  });

  it('rejects cross-site CSRF requests', async () => {
    const res = await POST(
      buildTriageRequest(
        { symptoms_or_notes: 'Chest tightness', service_name: 'Cardiology Consultation', default_duration_minutes: 30 },
        { 'sec-fetch-site': 'cross-site', origin: 'https://evil.example' },
      ),
    );
    expect(res.status).toBe(403);
    expect(mocks.generateContent).not.toHaveBeenCalled();
  });

  it('rejects roles outside clinic staff from running AI triage', async () => {
    mocks.requireClinicAccess.mockResolvedValue({
      clinicId: '11111111-1111-4111-8111-111111111111',
      role: 'patient',
    });

    const res = await POST(
      buildTriageRequest({
        symptoms_or_notes: 'High fever and cough since yesterday',
        service_name: 'General Consultation',
        default_duration_minutes: 20,
      }),
    );

    expect(res.status).toBe(403);
    expect(mocks.generateContent).not.toHaveBeenCalled();
  });

  it('returns 503 when GEMINI_API_KEY is not configured', async () => {
    delete process.env.GEMINI_API_KEY;

    const res = await POST(
      buildTriageRequest({
        symptoms_or_notes: 'High fever and cough since yesterday',
        service_name: 'General Consultation',
        default_duration_minutes: 20,
      }),
    );

    expect(res.status).toBe(503);
    const json = (await res.json()) as { code: string };
    expect(json.code).toBe('AI_UNCONFIGURED');
  });

  it('returns structured advisory urgency & duration and writes audit log', async () => {
    mocks.generateContent.mockResolvedValue({
      text: JSON.stringify({
        urgency: 'priority',
        suggested_duration_minutes: 45,
        suggested_buffer_minutes: 10,
        red_flags: ['Persistent high fever > 39C'],
        rationale: 'Extended evaluation recommended due to persistent fever.',
        rationale_ar: 'يوصى بمدة أطول لتقييم الحرارة المستمرة.',
      }),
    });

    const res = await POST(
      buildTriageRequest({
        symptoms_or_notes: 'Fever 39.5C for 3 days with chills',
        service_name: 'General Consultation',
        default_duration_minutes: 30,
      }),
    );

    expect(res.status).toBe(200);
    const payload = (await res.json()) as {
      data: {
        urgency: string;
        suggested_duration_minutes: number;
        suggested_buffer_minutes: number;
        advisory_note: string;
      };
    };

    expect(payload.data.urgency).toBe('priority');
    expect(payload.data.suggested_duration_minutes).toBe(45);
    expect(payload.data.suggested_buffer_minutes).toBe(10);
    expect(payload.data.advisory_note).toContain('recommendation');
    expect(mocks.generateContent).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gemini-4-hydrogen',
        config: expect.not.objectContaining({ temperature: expect.anything() }),
      }),
    );
    expect(mocks.writeAuditLog).toHaveBeenCalledTimes(1);
  });
});
