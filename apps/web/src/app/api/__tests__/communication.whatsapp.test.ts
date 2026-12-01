import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  requireClinicAccess: vi.fn(),
  from: vi.fn(),
  writeAuditLog: vi.fn(),
  enforceQuota: vi.fn(),
  trackUsage: vi.fn(),
  resolveClinicOwnerSmsDestination: vi.fn(),
  sendMock: vi.fn(),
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
vi.mock('@/lib/communication/sms-test', async () => {
  const actual = await vi.importActual<typeof import('@/lib/communication/sms-test')>('@/lib/communication/sms-test');
  return {
    ...actual,
    resolveClinicOwnerSmsDestination: mocks.resolveClinicOwnerSmsDestination,
  };
});
vi.mock('@cos/communication', async () => {
  const actual = await vi.importActual<typeof import('@cos/communication')>('@cos/communication');
  return {
    ...actual,
    MetaWhatsAppProvider: vi.fn().mockImplementation(function MockMetaProvider() {
      return {
        sendText: mocks.sendMock,
      };
    }),
  };
});

import { GET, PUT } from '../communication/whatsapp/route';
import { GET as GET_TEST, POST as POST_TEST } from '../communication/whatsapp/test/route';

const CLINIC_ID = '34000000-0000-4000-8000-000000000001';
const OWNER_ID = '14000000-0000-4000-8000-000000000001';

function makeQueryChain(result: { data?: unknown; error?: unknown }, capture?: { updated?: Record<string, unknown> }) {
  const chain: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'is', 'limit']) {
    chain[method] = vi.fn(() => chain);
  }
  chain.update = vi.fn((payload: Record<string, unknown>) => {
    if (capture) capture.updated = payload;
    return chain;
  });
  chain.insert = vi.fn((payload: Record<string, unknown>) => {
    if (capture) capture.updated = payload;
    return chain;
  });
  chain.single = vi.fn().mockResolvedValue(result);
  chain.maybeSingle = vi.fn().mockResolvedValue(result);
  return chain;
}

describe('WhatsApp communication API & security', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireClinicAccess.mockResolvedValue({
      supabase: { from: mocks.from },
      clinicId: CLINIC_ID,
      role: 'owner',
      internalUserId: OWNER_ID,
    });
    mocks.writeAuditLog.mockResolvedValue(undefined);
    mocks.enforceQuota.mockResolvedValue({ limit: 1000, used: 1 });
    mocks.trackUsage.mockResolvedValue(undefined);
    mocks.resolveClinicOwnerSmsDestination.mockResolvedValue({
      clinicName: 'Beirut Medical Center',
      ownerUserId: OWNER_ID,
      destination: '+9613123456',
      source: 'owner',
    });
    mocks.sendMock.mockResolvedValue({
      success: true,
      provider: 'meta',
      providerMessageId: 'wamid.test.001',
    });
  });

  it('redacts api_key and webhook_secret from GET /api/communication/whatsapp', async () => {
    mocks.from.mockReturnValue(
      makeQueryChain({
        data: {
          id: 'wa-1',
          clinic_id: CLINIC_ID,
          whatsapp_number: '+9613123456',
          phone_number_id: '100200300',
          business_account_id: '900800700',
          api_key: 'EAAG_SUPER_SECRET_TOKEN',
          webhook_secret: 'WH_SECRET_TOKEN',
          is_active: true,
          auto_notify_whatsapp: true,
        },
        error: null,
      }),
    );

    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body).toMatchObject({
      clinic_id: CLINIC_ID,
      whatsapp_number: '+9613123456',
      phone_number_id: '100200300',
      is_active: true,
      auto_notify_whatsapp: true,
      has_api_key: true,
      has_webhook_secret: true,
    });
    expect(body.api_key).toBeUndefined();
    expect(body.access_token).toBeUndefined();
    expect(body.webhook_secret).toBeUndefined();
  });

  it('rejects unauthorized roles on GET /api/communication/whatsapp', async () => {
    mocks.requireClinicAccess.mockResolvedValueOnce({
      supabase: { from: mocks.from },
      clinicId: CLINIC_ID,
      role: 'doctor',
    });

    const res = await GET();
    expect(res.status).toBe(403);
  });

  it('normalizes Lebanese whatsapp_number on PUT and preserves saved token when omitted', async () => {
    const capture: { updated?: Record<string, unknown> } = {};
    const existingLookup = makeQueryChain({ data: { id: 'wa-1' }, error: null });
    const updateChain = makeQueryChain(
      {
        data: {
          id: 'wa-1',
          clinic_id: CLINIC_ID,
          whatsapp_number: '+9613123456',
          phone_number_id: '100200300',
          business_account_id: null,
          api_key: 'EXISTING_TOKEN',
          is_active: true,
          auto_notify_whatsapp: true,
        },
        error: null,
      },
      capture,
    );

    let call = 0;
    mocks.from.mockImplementation(() => {
      call += 1;
      return call === 1 ? existingLookup : updateChain;
    });

    const req = new NextRequest('http://localhost:3000/api/communication/whatsapp', {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      body: JSON.stringify({
        whatsapp_number: '03 123 456',
        phone_number_id: '100200300',
        is_active: true,
        auto_notify_whatsapp: true,
        api_key: '',
      }),
    });

    const res = await PUT(req);
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(capture.updated?.whatsapp_number).toBe('+9613123456');
    expect(capture.updated?.api_key).toBeUndefined();
    expect(body.has_api_key).toBe(true);
    expect(body.api_key).toBeUndefined();
  });

  it('rejects cross-origin PUT requests to /api/communication/whatsapp', async () => {
    const req = new NextRequest('https://cos.nilelink.app/api/communication/whatsapp', {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: 'https://evil.example',
      },
      body: JSON.stringify({ is_active: true }),
    });

    const res = await PUT(req);
    expect(res.status).toBe(403);
  });

  it('returns masked WhatsApp test status and dispatches live test message via clinic credentials', async () => {
    const waLookup = makeQueryChain({
      data: {
        is_active: true,
        auto_notify_whatsapp: true,
        whatsapp_number: '+9613123456',
        phone_number_id: '100200300',
        api_key: 'EAAG_SECRET_TOKEN',
      },
      error: null,
    });
    const notifInsert = makeQueryChain({ data: { id: 'notif-wa-1' }, error: null });
    mocks.from.mockImplementation((table: string) =>
      table === 'whatsapp_config' ? waLookup : notifInsert,
    );

    const statusRes = await GET_TEST();
    expect(statusRes.status).toBe(200);
    const statusBody = await statusRes.json();
    expect(statusBody).toMatchObject({
      isActive: true,
      credentialsConfigured: true,
      whatsappNumberConfigured: true,
      recipientConfigured: true,
    });
    expect(JSON.stringify(statusBody)).not.toContain('EAAG_SECRET_TOKEN');
    expect(JSON.stringify(statusBody)).not.toContain('+9613123456');

    const postReq = new NextRequest('http://localhost:3000/api/communication/whatsapp/test', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      body: '{}',
    });

    const postRes = await POST_TEST(postReq);
    expect(postRes.status).toBe(200);
    const postBody = await postRes.json();
    expect(postBody).toMatchObject({
      success: true,
      provider: 'meta',
      providerMessageId: 'wamid.test.001',
    });
    expect(mocks.trackUsage).toHaveBeenCalledWith(CLINIC_ID, 'whatsapp_messages');
  });

  it('rejects POST /api/communication/whatsapp/test when WhatsApp integration is inactive', async () => {
    mocks.from.mockReturnValue(
      makeQueryChain({
        data: { is_active: false, whatsapp_number: '+9613123456' },
        error: null,
      }),
    );

    const req = new NextRequest('http://localhost:3000/api/communication/whatsapp/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://localhost:3000' },
      body: '{}',
    });

    const res = await POST_TEST(req);
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.code).toBe('WHATSAPP_INACTIVE');
  });
});
