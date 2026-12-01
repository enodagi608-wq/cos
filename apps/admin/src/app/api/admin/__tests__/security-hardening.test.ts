import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';
import { clinicCreateSchema } from '@/lib/admin/validators';
import { __resetAdminRateLimiter } from '@/lib/admin/rate-limit';

const mocks = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  requireAdmin: vi.fn(),
  requireSuperAdmin: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      signInWithPassword: mocks.signInWithPassword,
      signOut: mocks.signOut,
    },
  }),
}));

vi.mock('@/lib/admin/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/admin/auth')>();
  return {
    ...actual,
    requireAdmin: mocks.requireAdmin,
    requireSuperAdmin: mocks.requireSuperAdmin,
  };
});

import { POST as adminLoginPost } from '@/app/api/auth/login/route';
import { POST as createClinicPost } from '@/app/api/admin/clinics/route';
import { PATCH as flagPatch } from '@/app/api/admin/flags/route';

describe('COS Admin security & Lebanon-only enforcement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetAdminRateLimiter();
  });

  it('rejects non-Lebanon countries during clinic provisioning', () => {
    const outsideLebanon = clinicCreateSchema.safeParse({
      name: 'Foreign Clinic',
      country: 'Saudi Arabia',
      timezone: 'Asia/Riyadh',
    });
    expect(outsideLebanon.success).toBe(false);

    const insideLebanon = clinicCreateSchema.safeParse({
      name: 'Hamra Medical Center',
      country: 'Lebanon',
      governorate: 'beirut',
      area: 'Hamra',
      timezone: 'Asia/Beirut',
    });
    expect(insideLebanon.success).toBe(true);
  });

  it('blocks support agents from Super Admin mutations (clinics & feature flags)', async () => {
    mocks.requireSuperAdmin.mockRejectedValue(
      NextResponse.json(
        { code: 'FORBIDDEN', message: 'Super Admin privileges are required for this action' },
        { status: 403 },
      ),
    );

    const clinicRes = await createClinicPost(
      new NextRequest('http://localhost:3001/api/admin/clinics', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost:3001',
        },
        body: JSON.stringify({ name: 'Test Clinic', country: 'Lebanon' }),
      }),
    );
    expect(clinicRes.status).toBe(403);

    const flagRes = await flagPatch(
      new NextRequest('http://localhost:3001/api/admin/flags', {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost:3001',
        },
        body: JSON.stringify({
          id: '11111111-1111-4111-8111-111111111111',
          rollout_percent: 100,
        }),
      }),
    );
    expect(flagRes.status).toBe(403);
  });

  it('rejects cross-site CSRF requests on admin mutations before executing logic', async () => {
    const res = await createClinicPost(
      new NextRequest('http://localhost:3001/api/admin/clinics', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'sec-fetch-site': 'cross-site',
          origin: 'https://evil.example',
        },
        body: JSON.stringify({ name: 'Evil Clinic' }),
      }),
    );
    expect(res.status).toBe(403);
    expect(mocks.requireSuperAdmin).not.toHaveBeenCalled();
  });

  it('locks out admin sign-in after 5 consecutive failed attempts with Retry-After header', async () => {
    mocks.signInWithPassword.mockResolvedValue({
      data: { session: null, user: null },
      error: { message: 'Invalid credentials' },
    });

    const req = new NextRequest('http://localhost:3001/api/auth/login', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3001',
        'x-forwarded-for': '198.51.100.77',
      },
      body: JSON.stringify({ email: 'superadmin@cos.lb', password: 'wrong' }),
    });

    for (let i = 0; i < 5; i += 1) {
      const attempt = await adminLoginPost(req.clone() as NextRequest);
      expect(attempt.status).toBe(401);
    }

    const locked = await adminLoginPost(req.clone() as NextRequest);
    expect(locked.status).toBe(429);
    expect(Number(locked.headers.get('Retry-After'))).toBeGreaterThan(0);
  });
});
