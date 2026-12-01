import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  requireSuperAdmin: vi.fn(),
}));

vi.mock('@/lib/admin/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/admin/auth')>();
  return {
    ...actual,
    requireAdmin: mocks.requireAdmin,
    requireSuperAdmin: mocks.requireSuperAdmin,
  };
});

import {
  DEFAULT_PLATFORM_SETTINGS,
  GET as getSettings,
  PUT as putSettings,
} from '@/app/api/admin/platform-settings/route';
import {
  DELETE as deletePlan,
  PATCH as patchPlan,
  POST as postPlan,
} from '@/app/api/admin/plans/route';

function makeSettingsSupabaseMock(existingRow: Record<string, unknown> | null = null) {
  const upserts: unknown[] = [];
  const events: unknown[] = [];

  const from = vi.fn((table: string) => {
    let upserted: Record<string, unknown> | null = null;
    const builder = {
      select: vi.fn(() => builder),
      eq: vi.fn(() => builder),
      maybeSingle: vi.fn(async () => ({ data: existingRow, error: null })),
      upsert: vi.fn((payload: Record<string, unknown>) => {
        upserted = payload;
        upserts.push(payload);
        return builder;
      }),
      single: vi.fn(async () => ({ data: upserted ?? existingRow, error: null })),
      insert: vi.fn(async (payload: Record<string, unknown>) => {
        if (table === 'platform_events') events.push(payload);
        return { data: payload, error: null };
      }),
    };
    return builder;
  });

  return { supabase: { from }, upserts, events };
}

function makePlansSupabaseMock({
  activeSubscriptionCount = 0,
  planId = '22222222-2222-4222-8222-222222222222',
} = {}) {
  const calls: Array<{ table: string; op: string; payload?: unknown }> = [];

  const from = vi.fn((table: string) => {
    let insertedOrUpdated: Record<string, unknown> | null = null;
    let isHeadCount = false;

    const builder: Record<string, any> = {
      select: vi.fn((_cols?: string, opts?: { count?: string; head?: boolean }) => {
        if (opts?.head) {
          isHeadCount = true;
        }
        return builder;
      }),
      eq: vi.fn(() => builder),
      in: vi.fn(async () => {
        if (isHeadCount && table === 'clinic_subscriptions') {
          return { count: activeSubscriptionCount, error: null };
        }
        return { data: [], error: null };
      }),
      insert: vi.fn((payload: Record<string, unknown> | Array<Record<string, unknown>>) => {
        calls.push({ table, op: 'insert', payload });
        if (!Array.isArray(payload)) {
          insertedOrUpdated = { id: planId, ...payload };
        }
        return builder;
      }),
      update: vi.fn((payload: Record<string, unknown>) => {
        calls.push({ table, op: 'update', payload });
        insertedOrUpdated = { id: planId, ...payload };
        return builder;
      }),
      upsert: vi.fn(async (payload: unknown) => {
        calls.push({ table, op: 'upsert', payload });
        return { data: payload, error: null };
      }),
      delete: vi.fn(() => {
        calls.push({ table, op: 'delete' });
        return builder;
      }),
      single: vi.fn(async () => {
        if (table === 'plans') {
          return {
            data: insertedOrUpdated ?? {
              id: planId,
              name: 'Pro Clinic',
              slug: 'pro-clinic',
              status: 'active',
              plan_prices: [],
              plan_limits: [],
              plan_features: [],
            },
            error: null,
          };
        }
        return { data: insertedOrUpdated, error: null };
      }),
      then: (resolve: (value: { error: null }) => void) => resolve({ error: null }),
    };

    return builder;
  });

  return { supabase: { from }, calls };
}

describe('Admin Platform CMS & Plans API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns default platform settings via GET when row does not exist', async () => {
    const { supabase } = makeSettingsSupabaseMock(null);
    mocks.requireAdmin.mockResolvedValue({ supabase });

    const res = await getSettings();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.platform_name).toBe(DEFAULT_PLATFORM_SETTINGS.platform_name);
    expect(Array.isArray(json.data.pwa_shortcuts)).toBe(true);
    expect(json.data.pwa_shortcuts.length).toBeGreaterThan(0);
  });

  it('rejects unsafe javascript/external shortcut URLs and SVG data URIs in platform settings PUT', async () => {
    const { supabase } = makeSettingsSupabaseMock();
    mocks.requireSuperAdmin.mockResolvedValue({
      supabase,
      internalUserId: 'admin-1',
      user: { id: 'auth-admin-1' },
    });

    const badShortcutRes = await putSettings(
      new NextRequest('http://localhost:3001/api/admin/platform-settings', {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost:3001',
        },
        body: JSON.stringify({
          ...DEFAULT_PLATFORM_SETTINGS,
          pwa_shortcuts: [
            {
              id: 'bad-sc',
              name: 'Evil',
              short_name: 'Evil',
              description: '',
              url: 'https://evil.example/phish',
              icon: '/pwa-192x192.png',
            },
          ],
        }),
      }),
    );
    expect(badShortcutRes.status).toBe(400);

    const badLogoRes = await putSettings(
      new NextRequest('http://localhost:3001/api/admin/platform-settings', {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost:3001',
        },
        body: JSON.stringify({
          ...DEFAULT_PLATFORM_SETTINGS,
          logo_url: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
        }),
      }),
    );
    expect(badLogoRes.status).toBe(400);
  });

  it('saves valid platform CMS logo, rules, FAQs, services, and PWA shortcuts and records audit event', async () => {
    const { supabase, upserts, events } = makeSettingsSupabaseMock();
    mocks.requireSuperAdmin.mockResolvedValue({
      supabase,
      internalUserId: 'admin-1',
      user: { id: 'auth-admin-1' },
    });

    const { id: _omitted, ...validInput } = DEFAULT_PLATFORM_SETTINGS;
    const res = await putSettings(
      new NextRequest('http://localhost:3001/api/admin/platform-settings', {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost:3001',
        },
        body: JSON.stringify({
          ...validInput,
          platform_name: 'MedCOS Lebanon',
          logo_url: 'https://cdn.cos.nilelink.app/logo.png',
          rules_en: 'Updated clinic platform rules',
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(upserts).toHaveLength(1);
    expect(events).toHaveLength(1);
    const json = await res.json();
    expect(json.data.platform_name).toBe('MedCOS Lebanon');
  });

  it('blocks non-super-admin from updating platform settings', async () => {
    mocks.requireSuperAdmin.mockRejectedValue(
      NextResponse.json({ code: 'FORBIDDEN' }, { status: 403 }),
    );
    const { id: _omitted, ...validInput } = DEFAULT_PLATFORM_SETTINGS;

    const res = await putSettings(
      new NextRequest('http://localhost:3001/api/admin/platform-settings', {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost:3001',
        },
        body: JSON.stringify(validInput),
      }),
    );
    expect(res.status).toBe(403);
  });

  it('creates and updates plans with pricing, limits, features, and status normalization', async () => {
    const { supabase, calls } = makePlansSupabaseMock();
    mocks.requireSuperAdmin.mockResolvedValue({
      supabase,
      internalUserId: 'admin-1',
      user: { id: 'auth-admin-1' },
    });

    const createRes = await postPlan(
      new NextRequest('http://localhost:3001/api/admin/plans', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost:3001',
        },
        body: JSON.stringify({
          name: 'Growth Plan',
          slug: 'growth',
          monthly_price: 79,
          yearly_price: 790,
          limits: { doctors: 5, patients: 1000, storage_mb: 2048 },
          features: { appointments: true, api_access: false },
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    expect(calls.some((c) => c.table === 'plan_prices' && c.op === 'insert')).toBe(true);
    expect(calls.some((c) => c.table === 'plan_limits' && c.op === 'upsert')).toBe(true);
    expect(calls.some((c) => c.table === 'plan_features' && c.op === 'upsert')).toBe(true);

    const patchRes = await patchPlan(
      new NextRequest('http://localhost:3001/api/admin/plans', {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost:3001',
        },
        body: JSON.stringify({
          id: '22222222-2222-4222-8222-222222222222',
          status: 'inactive',
          monthly_price: 89,
          limits: { doctors: 8 },
        }),
      }),
    );
    expect(patchRes.status).toBe(200);
    const planUpdateCall = calls.find((c) => c.table === 'plans' && c.op === 'update');
    expect(planUpdateCall?.payload).toMatchObject({ status: 'hidden' });
  });

  it('archives a plan with active clinic subscriptions instead of hard-deleting it, and deletes unused plans', async () => {
    const withSubs = makePlansSupabaseMock({ activeSubscriptionCount: 3 });
    mocks.requireSuperAdmin.mockResolvedValue({
      supabase: withSubs.supabase,
      internalUserId: 'admin-1',
      user: { id: 'auth-admin-1' },
    });

    const archiveRes = await deletePlan(
      new NextRequest('http://localhost:3001/api/admin/plans?id=22222222-2222-4222-8222-222222222222', {
        method: 'DELETE',
        headers: { origin: 'http://localhost:3001' },
      }),
    );
    expect(archiveRes.status).toBe(200);
    expect(await archiveRes.json()).toMatchObject({ archived: true, deleted: false });

    const unused = makePlansSupabaseMock({ activeSubscriptionCount: 0 });
    mocks.requireSuperAdmin.mockResolvedValue({
      supabase: unused.supabase,
      internalUserId: 'admin-1',
      user: { id: 'auth-admin-1' },
    });

    const deleteRes = await deletePlan(
      new NextRequest('http://localhost:3001/api/admin/plans?id=22222222-2222-4222-8222-222222222222', {
        method: 'DELETE',
        headers: { origin: 'http://localhost:3001' },
      }),
    );
    expect(deleteRes.status).toBe(200);
    expect(await deleteRes.json()).toMatchObject({ deleted: true, archived: false });
    expect(unused.calls.some((c) => c.table === 'plans' && c.op === 'delete')).toBe(true);
  });
});
