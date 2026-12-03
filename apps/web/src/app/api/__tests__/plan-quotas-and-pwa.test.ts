import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextResponse } from 'next/server';

const mocks = vi.hoisted(() => ({
  getServiceClient: vi.fn(),
  requireAuth: vi.fn(),
  getMonthlyUsage: vi.fn(),
  incrementUsageService: vi.fn(),
  ensureSubscription: vi.fn(),
}));

vi.mock('@/lib/supabase/service', () => ({
  getServiceClient: mocks.getServiceClient,
}));

vi.mock('@/lib/api/utils', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/utils')>('@/lib/api/utils');
  return { ...actual, requireAuth: mocks.requireAuth };
});

vi.mock('@/lib/billing/usage', () => ({
  getMonthlyUsage: mocks.getMonthlyUsage,
  incrementUsageService: mocks.incrementUsageService,
}));

vi.mock('@/lib/billing/subscriptions', () => ({
  ensureSubscription: mocks.ensureSubscription,
}));

import { enforceQuota, QuotaExceededError } from '@/lib/billing/enforce';
import { resolvePlanLimitValue } from '@/lib/billing/quota';
import { GET as getOnboardingPlan } from '@/app/api/onboarding/plan/route';
import manifest from '@/app/manifest';

const clinicId = '34000000-0000-4000-8000-000000000001';

function makeQuotaServiceMock({
  subscriptionStatus = 'active',
  doctorsCount = 1,
  appointmentsCount = 10,
  limits = [
    { resource_key: 'doctors', limit_value: 2 },
    { resource_key: 'appointments_per_month', limit_value: 20 },
  ],
}: {
  subscriptionStatus?: string;
  doctorsCount?: number;
  appointmentsCount?: number;
  limits?: Array<{ resource_key: string; limit_value: number | null }>;
} = {}) {
  return {
    from: vi.fn((table: string) => {
      const builder: Record<string, any> = {
        select: vi.fn(() => builder),
        eq: vi.fn(() => builder),
        is: vi.fn(() => builder),
        gte: vi.fn(() => builder),
        maybeSingle: vi.fn(async () => {
          if (table === 'clinic_subscriptions') {
            return {
              data: {
                id: 'sub-1',
                status: subscriptionStatus,
                plan_id: 'plan-1',
                plan: {
                  id: 'plan-1',
                  slug: 'starter',
                  name: 'Starter',
                  plan_limits: limits,
                },
              },
              error: null,
            };
          }
          return { data: null, error: null };
        }),
        then: (resolve: (val: { count: number; error: null }) => void) => {
          if (table === 'doctors') return resolve({ count: doctorsCount, error: null });
          if (table === 'appointments') return resolve({ count: appointmentsCount, error: null });
          return resolve({ count: 0, error: null });
        },
      };
      return builder;
    }),
  };
}

describe('Plan quota enforcement, onboarding plan API & PWA manifest', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getMonthlyUsage.mockResolvedValue({});
  });

  it('allows operations within clinic_subscriptions plan_limits and blocks when over quota', async () => {
    mocks.getServiceClient.mockReturnValue(makeQuotaServiceMock({ doctorsCount: 1 }));
    await expect(enforceQuota(clinicId, 'doctors', 1)).resolves.toEqual({ limit: 2, used: 1 });

    mocks.getServiceClient.mockReturnValue(makeQuotaServiceMock({ doctorsCount: 2 }));
    await expect(enforceQuota(clinicId, 'doctors', 1)).rejects.toBeInstanceOf(QuotaExceededError);
  });

  it('blocks canceled or expired clinic subscriptions regardless of current usage', async () => {
    mocks.getServiceClient.mockReturnValue(
      makeQuotaServiceMock({ subscriptionStatus: 'canceled', doctorsCount: 0 }),
    );
    await expect(enforceQuota(clinicId, 'doctors', 1)).rejects.toBeInstanceOf(QuotaExceededError);
  });

  it('converts storage_mb plan limits into byte limits', () => {
    const resolved = resolvePlanLimitValue(
      [{ resource_key: 'storage_mb', limit_value: 250 }],
      'starter',
      'storage_bytes',
    );
    expect(resolved).toEqual({
      limit: 250 * 1024 * 1024,
      matchedKey: 'storage_mb',
    });
  });

  it('loads the selected plan during onboarding or rejects unauthenticated requests', async () => {
    mocks.requireAuth.mockRejectedValueOnce(NextResponse.json({ error: 'Unauthorized' }, { status: 401 }));
    const unauthRes = await getOnboardingPlan();
    expect(unauthRes.status).toBe(401);

    mocks.requireAuth.mockResolvedValueOnce({ user: { id: 'auth-owner-1' } });
    mocks.getServiceClient.mockReturnValue({
      from: vi.fn((table: string) => {
        const builder: Record<string, any> = {
          select: vi.fn(() => builder),
          eq: vi.fn(() => builder),
          order: vi.fn(() => builder),
          limit: vi.fn(() => builder),
          maybeSingle: vi.fn(async () => {
            if (table === 'users') return { data: { id: 'user-1', selected_plan_id: 'plan-pro' }, error: null };
            if (table === 'clinic_users') return { data: null, error: null };
            if (table === 'plans') {
              return {
                data: {
                  id: 'plan-pro',
                  name: 'Growth',
                  slug: 'growth',
                  trial_days: 14,
                  plan_prices: [{ billing_interval: 'monthly', amount: 79, currency: 'USD' }],
                  plan_limits: [{ resource_key: 'doctors', limit_value: 10 }],
                  plan_features: [{ feature_key: 'appointments', enabled: true }],
                },
                error: null,
              };
            }
            return { data: null, error: null };
          }),
        };
        return builder;
      }),
    });

    const okRes = await getOnboardingPlan();
    expect(okRes.status).toBe(200);
    const json = await okRes.json();
    expect(json.data.plan.slug).toBe('growth');
    expect(json.data.billing_interval).toBe('monthly');
  });

  it('generates PWA manifest with PNG/maskable icons and sanitized relative admin shortcuts', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role';

    mocks.getServiceClient.mockReturnValue({
      from: vi.fn(() => {
        const builder: Record<string, any> = {
          select: vi.fn(() => builder),
          eq: vi.fn(() => builder),
          maybeSingle: vi.fn(async () => ({
            data: {
              id: 'default',
              platform_name: 'COS Lebanon',
              short_name: 'COS',
              tagline_en: 'Clinic Operating System',
              theme_color: '#0F766E',
              background_color: '#0F172A',
              pwa_shortcuts: [
                {
                  id: 'safe-1',
                  name: 'Live Reception',
                  short_name: 'Reception',
                  description: 'Open live reception desk',
                  url: '/reception',
                  icon: '/pwa-192x192.png',
                },
                {
                  id: 'unsafe-1',
                  name: 'External Phish',
                  url: 'https://evil.example/steal',
                },
                {
                  id: 'unsafe-2',
                  name: 'Proto Relative',
                  url: '//evil.example/steal',
                },
              ],
            },
            error: null,
          })),
        };
        return builder;
      }),
    });

    const generated = await manifest();
    expect(generated.name).toContain('COS Lebanon');
    expect(generated.theme_color).toBe('#0F766E');
    expect(generated.background_color).toBe('#0F172A');
    expect(generated.display).toBe('standalone');
    expect(generated.start_url).toBe('/?source=pwa');
    expect(generated.prefer_related_applications).toBe(false);
    expect(generated.icons?.some((i) => i.src === '/apple-touch-icon.png' && i.sizes === '180x180')).toBe(true);
    expect(generated.icons?.some((i) => i.src === '/pwa-192x192.png' && i.type === 'image/png')).toBe(true);
    expect(generated.icons?.some((i) => i.src === '/pwa-maskable-512x512.png' && i.purpose === 'maskable')).toBe(true);
    expect(generated.shortcuts).toHaveLength(1);
    expect(generated.shortcuts?.[0]?.url).toBe('/reception');
  });
});
