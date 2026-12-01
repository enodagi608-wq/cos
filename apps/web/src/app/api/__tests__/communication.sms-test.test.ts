import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  requireClinicAccess: vi.fn(),
  writeAuditLog: vi.fn(),
  enforceQuota: vi.fn(),
  trackUsage: vi.fn(),
  getServiceClient: vi.fn(),
  rateLimitOrThrow: vi.fn(),
}));

vi.mock('@/lib/api/utils', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/utils')>('@/lib/api/utils');
  return { ...actual, requireClinicAccess: mocks.requireClinicAccess };
});
vi.mock('@/lib/audit', () => ({ writeAuditLog: mocks.writeAuditLog }));
vi.mock('@/lib/billing/enforce', () => ({
  enforceQuota: mocks.enforceQuota,
  trackUsage: mocks.trackUsage,
  QuotaExceededError: class QuotaExceededError extends Error {},
}));
vi.mock('@/lib/supabase/service', () => ({
  getServiceClient: mocks.getServiceClient,
}));
vi.mock('@/lib/api/rate-limit', () => ({
  rateLimitOrThrow: mocks.rateLimitOrThrow,
}));

import { GET, POST } from '../communication/sms/test/route';

const clinicId = '34000000-0000-4000-8000-000000000001';
const ownerId = '44000000-0000-4000-8000-000000000001';
const callerId = '44000000-0000-4000-8000-000000000002';

interface SupabaseFixture {
  clinic?: { id: string; name?: string | null; phone?: string | null } | null;
  memberships?: Array<{ user_id: string; is_owner?: boolean | null; role?: string | null }>;
  ownerUser?: { id: string; phone?: string | null } | null;
  serviceOwnerUser?: { id: string; phone?: string | null } | null;
}

function createSupabaseMock(fixture: SupabaseFixture) {
  const insertedNotifications: Array<Record<string, unknown>> = [];

  const from = vi.fn((table: string) => {
    const state: { action: 'select' | 'insert'; payload?: Record<string, unknown> } = { action: 'select' };
    const builder = {
      select: vi.fn(() => builder),
      insert: vi.fn((payload: Record<string, unknown>) => {
        state.action = 'insert';
        state.payload = payload;
        insertedNotifications.push(payload);
        return builder;
      }),
      eq: vi.fn(() => builder),
      or: vi.fn(() => builder),
      maybeSingle: vi.fn(async () => {
        if (table === 'clinics') return { data: fixture.clinic ?? null, error: null };
        if (table === 'users') return { data: fixture.ownerUser ?? null, error: null };
        if (table === 'notifications' && state.action === 'insert') {
          return { data: { id: 'notif-test-1', ...state.payload }, error: null };
        }
        return { data: null, error: null };
      }),
      then: (resolve: (val: unknown) => void, reject?: (err: unknown) => void) => {
        if (table === 'clinic_users') {
          return Promise.resolve({ data: fixture.memberships ?? [], error: null }).then(resolve, reject);
        }
        return Promise.resolve({ data: [], error: null }).then(resolve, reject);
      },
    };
    return builder;
  });

  const serviceFrom = vi.fn(() => ({
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn(async () => ({ data: fixture.serviceOwnerUser ?? null, error: null })),
  }));

  mocks.getServiceClient.mockReturnValue({ from: serviceFrom });

  return { supabase: { from }, insertedNotifications };
}

function makePostRequest(body?: unknown) {
  return new NextRequest('http://localhost/api/communication/sms/test', {
    method: 'POST',
    ...(body === undefined
      ? {}
      : {
          headers: { 'content-type': 'application/json' },
          body: typeof body === 'string' ? body : JSON.stringify(body),
        }),
  });
}

describe('/api/communication/sms/test', () => {
  const origEnv = { ...process.env };
  const fetchSpy = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.TWILIO_ACCOUNT_SID = 'AC_TEST_SID_123';
    process.env.TWILIO_AUTH_TOKEN = 'TEST_SECRET_TOKEN_XYZ';
    process.env.TWILIO_FROM_NUMBER = '+15550001111';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'srv-role-test';

    vi.stubGlobal('fetch', fetchSpy);
    mocks.enforceQuota.mockResolvedValue(undefined);
    mocks.trackUsage.mockResolvedValue(undefined);
    mocks.writeAuditLog.mockResolvedValue(undefined);
    mocks.rateLimitOrThrow.mockReturnValue(undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    process.env = { ...origEnv };
  });

  it('rejects roles without communication management permission', async () => {
    const { supabase } = createSupabaseMock({});
    mocks.requireClinicAccess.mockResolvedValue({
      supabase,
      clinicId,
      role: 'doctor',
      internalUserId: callerId,
    });

    const getRes = await GET();
    expect(getRes.status).toBe(403);

    const postRes = await POST(makePostRequest({}));
    expect(postRes.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('returns masked SMS status without exposing Twilio credentials', async () => {
    const { supabase } = createSupabaseMock({
      clinic: { id: clinicId, name: 'Nile Clinic', phone: '+9611222333' },
      memberships: [{ user_id: ownerId, is_owner: true, role: 'owner' }],
      ownerUser: { id: ownerId, phone: '+96170123456' },
    });
    mocks.requireClinicAccess.mockResolvedValue({
      supabase,
      clinicId,
      role: 'owner',
      internalUserId: ownerId,
    });

    const res = await GET();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({
      twilioConfigured: true,
      fromNumberMasked: '+155••••111',
      recipientConfigured: true,
      recipientPhoneMasked: '+961••••456',
      recipientSource: 'owner',
    });
    const raw = JSON.stringify(json);
    expect(raw).not.toContain('AC_TEST_SID_123');
    expect(raw).not.toContain('TEST_SECRET_TOKEN_XYZ');
    expect(raw).not.toContain('+96170123456');
  });

  it('rejects unexpected body fields such as arbitrary recipient overrides', async () => {
    const { supabase } = createSupabaseMock({});
    mocks.requireClinicAccess.mockResolvedValue({
      supabase,
      clinicId,
      role: 'owner',
      internalUserId: ownerId,
    });

    const res = await POST(makePostRequest({ to: '+15559999999' }));
    expect(res.status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('sends a real Twilio test SMS to the clinic owner phone and logs notification', async () => {
    const { supabase, insertedNotifications } = createSupabaseMock({
      clinic: { id: clinicId, name: 'Nile Clinic', phone: '+9611222333' },
      memberships: [{ user_id: ownerId, is_owner: true, role: 'owner' }],
      ownerUser: null,
      serviceOwnerUser: { id: ownerId, phone: '+96170123456' },
    });
    mocks.requireClinicAccess.mockResolvedValue({
      supabase,
      clinicId,
      role: 'manager',
      internalUserId: callerId,
    });

    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ sid: 'SM_TEST_001' }), { status: 201 }),
    );

    const res = await POST(makePostRequest({}));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({
      success: true,
      provider: 'twilio',
      providerMessageId: 'SM_TEST_001',
      recipientMasked: '+961••••456',
      recipientSource: 'owner',
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://api.twilio.com/2010-04-01/Accounts/AC_TEST_SID_123/Messages.json',
      expect.objectContaining({ method: 'POST' }),
    );
    const sentBody = String(fetchSpy.mock.calls[0]?.[1]?.body ?? '');
    expect(sentBody).toContain('To=%2B96170123456');
    expect(sentBody).toContain('From=%2B15550001111');
    expect(sentBody).toContain('Nile+Clinic');

    expect(insertedNotifications).toHaveLength(1);
    expect(insertedNotifications[0]).toMatchObject({
      clinic_id: clinicId,
      user_id: ownerId,
      channel: 'sms',
      status: 'sent',
      provider: 'twilio',
      provider_message_id: 'SM_TEST_001',
    });
    expect(mocks.trackUsage).toHaveBeenCalledWith(clinicId, 'sms_messages');
    expect(mocks.writeAuditLog).toHaveBeenCalledTimes(1);
  });

  it('falls back to clinic phone when owner user phone is empty', async () => {
    const { supabase } = createSupabaseMock({
      clinic: { id: clinicId, name: 'Nile Clinic', phone: '+9611222333' },
      memberships: [{ user_id: ownerId, is_owner: true, role: 'owner' }],
      ownerUser: { id: ownerId, phone: null },
      serviceOwnerUser: { id: ownerId, phone: null },
    });
    mocks.requireClinicAccess.mockResolvedValue({
      supabase,
      clinicId,
      role: 'owner',
      internalUserId: ownerId,
    });

    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ sid: 'SM_TEST_002' }), { status: 201 }),
    );

    const res = await POST(makePostRequest());
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.recipientSource).toBe('clinic');
    expect(json.recipientMasked).toBe('+961••••333');
    const sentBody = String(fetchSpy.mock.calls[0]?.[1]?.body ?? '');
    expect(sentBody).toContain('To=%2B9611222333');
  });

  it('returns 400 when neither owner phone nor clinic phone is configured', async () => {
    const { supabase } = createSupabaseMock({
      clinic: { id: clinicId, name: 'Nile Clinic', phone: null },
      memberships: [{ user_id: ownerId, is_owner: true, role: 'owner' }],
      ownerUser: { id: ownerId, phone: null },
      serviceOwnerUser: { id: ownerId, phone: null },
    });
    mocks.requireClinicAccess.mockResolvedValue({
      supabase,
      clinicId,
      role: 'owner',
      internalUserId: ownerId,
    });

    const res = await POST(makePostRequest({}));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.code).toBe('MISSING_OWNER_PHONE');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('returns 422 when Twilio credentials are missing and surfaces Twilio failure cleanly', async () => {
    delete process.env.TWILIO_AUTH_TOKEN;
    const { supabase } = createSupabaseMock({
      clinic: { id: clinicId, name: 'Nile Clinic', phone: '+9611222333' },
      memberships: [{ user_id: ownerId, is_owner: true, role: 'owner' }],
      ownerUser: { id: ownerId, phone: '+96170123456' },
    });
    mocks.requireClinicAccess.mockResolvedValue({
      supabase,
      clinicId,
      role: 'owner',
      internalUserId: ownerId,
    });

    const res = await POST(makePostRequest({}));
    expect(res.status).toBe(422);
    const json = await res.json();
    expect(json.code).toBe('PROVIDER_NOT_CONFIGURED');
    expect(fetchSpy).not.toHaveBeenCalled();

    process.env.TWILIO_AUTH_TOKEN = 'TEST_SECRET_TOKEN_XYZ';
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ message: 'Unverified number', code: 21608 }), { status: 400 }),
    );
    const failRes = await POST(makePostRequest({}));
    expect(failRes.status).toBe(422);
    const failJson = await failRes.json();
    expect(failJson).toMatchObject({
      success: false,
      code: 'SMS_DELIVERY_FAILED',
      provider: 'twilio',
    });
    expect(failJson.message).toContain('21608');
    expect(mocks.trackUsage).not.toHaveBeenCalled();
  });
});
