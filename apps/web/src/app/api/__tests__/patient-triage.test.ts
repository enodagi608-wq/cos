import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  getServiceClient: vi.fn(),
  analyzeIntakeTriage: vi.fn(),
  enforceQuota: vi.fn(),
  trackUsage: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      getUser: mocks.getUser,
    },
  }),
}));

vi.mock('@/lib/supabase/service', () => ({
  getServiceClient: mocks.getServiceClient,
}));

vi.mock('@/lib/ai/triage', async () => {
  const actual = await vi.importActual<typeof import('@/lib/ai/triage')>('@/lib/ai/triage');
  return {
    ...actual,
    analyzeIntakeTriage: mocks.analyzeIntakeTriage,
  };
});

vi.mock('@/lib/billing/enforce', async () => {
  const actual = await vi.importActual<typeof import('@/lib/billing/enforce')>('@/lib/billing/enforce');
  return {
    ...actual,
    enforceQuota: mocks.enforceQuota,
    trackUsage: mocks.trackUsage,
  };
});

import { POST } from '@/app/api/public/patient/triage/route';
import { QuotaExceededError } from '@/lib/billing/enforce';

function makeServiceMock({
  hasPatient = true,
  clinicId = '34000000-0000-4000-8000-000000000001',
  serviceRow = { name: 'Root Canal Assessment', duration_minutes: 45 },
} = {}) {
  return {
    from: vi.fn((table: string) => {
      const builder: Record<string, any> = {
        select: vi.fn(() => builder),
        eq: vi.fn(() => builder),
        is: vi.fn(() => builder),
        limit: vi.fn(() => builder),
        maybeSingle: vi.fn(async () => {
          if (table === 'patients') {
            return { data: hasPatient ? { id: 'pat-1', clinic_id: clinicId } : null, error: null };
          }
          if (table === 'clinics') {
            return { data: clinicId ? { id: clinicId } : null, error: null };
          }
          if (table === 'services') {
            return { data: serviceRow, error: null };
          }
          return { data: null, error: null };
        }),
      };
      return builder;
    }),
  };
}

describe('POST /api/public/patient/triage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.enforceQuota.mockResolvedValue({ limit: 100, used: 1 });
    mocks.trackUsage.mockResolvedValue(undefined);
  });

  it('rejects unauthenticated requests and cross-origin CSRF attempts', async () => {
    const csrfRes = await POST(
      new NextRequest('http://localhost:3000/api/public/patient/triage', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://evil.example',
          'sec-fetch-site': 'cross-site',
        },
        body: JSON.stringify({ symptoms: 'Headache', service_name: 'Consultation' }),
      }),
    );
    expect(csrfRes.status).toBe(403);

    mocks.getUser.mockResolvedValue({ data: { user: null } });
    const unauthRes = await POST(
      new NextRequest('http://localhost:3000/api/public/patient/triage', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost:3000',
        },
        body: JSON.stringify({ symptoms: 'Headache', service_name: 'Consultation' }),
      }),
    );
    expect(unauthRes.status).toBe(401);
  });

  it('assesses patient symptoms using authoritative clinic service details and respects plan AI quota', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'auth-pat-1' } } });
    mocks.getServiceClient.mockReturnValue(makeServiceMock());
    mocks.analyzeIntakeTriage.mockResolvedValue({
      urgency: 'priority',
      suggested_duration_minutes: 60,
      suggested_buffer_minutes: 10,
      red_flags: [],
      rationale: 'Persistent acute dental pain warrants extended diagnostic evaluation.',
      rationale_ar: 'الألم الحاد المستمر يستدعي وقتاً أطول للفحص.',
      advisory_note: 'Advisory only.',
    });

    const serviceId = '64000000-0000-4000-8000-000000000001';
    const res = await POST(
      new NextRequest('http://localhost:3000/api/public/patient/triage', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost:3000',
        },
        body: JSON.stringify({
          symptoms: 'Severe molar pain and sensitivity since last night',
          service_id: serviceId,
          service_name: 'Fallback Name',
          clinic_slug: 'beirut-dental',
          default_duration_minutes: 30,
          locale: 'en',
        }),
      }),
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.urgency).toBe('priority');
    expect(json.data.suggested_duration_minutes).toBe(60);
    expect(mocks.analyzeIntakeTriage).toHaveBeenCalledWith(
      expect.objectContaining({
        serviceName: 'Root Canal Assessment',
        defaultDurationMinutes: 45,
      }),
    );
    expect(mocks.trackUsage).toHaveBeenCalledWith('34000000-0000-4000-8000-000000000001', 'ai_credits');
  });

  it('returns 403 QUOTA_EXCEEDED when clinic AI triage quota is exhausted', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'auth-pat-1' } } });
    mocks.getServiceClient.mockReturnValue(makeServiceMock());
    mocks.enforceQuota.mockRejectedValue(new QuotaExceededError('ai_credits', 10, 10));

    const res = await POST(
      new NextRequest('http://localhost:3000/api/public/patient/triage', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost:3000',
        },
        body: JSON.stringify({
          symptoms: 'Fever and sore throat for 2 days',
          service_id: '64000000-0000-4000-8000-000000000001',
          service_name: 'General Consultation',
          clinic_slug: 'beirut-medical',
        }),
      }),
    );

    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: 'QUOTA_EXCEEDED' });
  });
});
