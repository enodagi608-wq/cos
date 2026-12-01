import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import {
  assertSameOrigin,
  assertUuid,
  isSafeAvatarUrl,
  sanitizePostgrestTerm,
} from '../security';
import {
  __resetRateLimiter,
  checkLoginThrottle,
  clearLoginFailures,
  recordLoginFailure,
} from '../rate-limit';
import { validateFile, validateFileSignature } from '@/lib/upload';

const mocks = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  requireClinicAccess: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      signInWithPassword: mocks.signInWithPassword,
    },
  }),
}));

vi.mock('@/lib/api/utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/utils')>();
  return {
    ...actual,
    requireClinicAccess: mocks.requireClinicAccess,
  };
});

import { POST as loginPost } from '@/app/api/auth/login/route';
import { PUT as commSettingsPut } from '@/app/api/communication/settings/route';

describe('web security hardening PoC verification', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetRateLimiter();
  });

  it('blocks cross-origin requests, cross-site Sec-Fetch-Site headers, and malformed Origins', () => {
    const crossSiteReq = new NextRequest('http://localhost:3000/api/clinics', {
      method: 'POST',
      headers: {
        'sec-fetch-site': 'cross-site',
        origin: 'http://localhost:3000',
      },
    });
    expect(() => assertSameOrigin(crossSiteReq)).toThrow();

    const evilOriginReq = new NextRequest('https://cos.nilelink.app/api/clinics', {
      method: 'POST',
      headers: {
        origin: 'https://attacker.example',
      },
    });
    expect(() => assertSameOrigin(evilOriginReq)).toThrow();

    const malformedOriginReq = new NextRequest('https://cos.nilelink.app/api/clinics', {
      method: 'POST',
      headers: {
        origin: 'not a url',
      },
    });
    expect(() => assertSameOrigin(malformedOriginReq)).toThrow();
  });

  it('sanitizes PostgREST filter operators and validates UUIDs strictly', () => {
    const injected = sanitizePostgrestTerm('john),email.ilike.%admin%');
    expect(injected).not.toContain(',');
    expect(injected).not.toContain('(');
    expect(injected).not.toContain(')');
    expect(injected).not.toContain('%');
    expect(injected).not.toContain('.');

    expect(() => assertUuid("not-a-uuid' OR 1=1", 'clinicId')).toThrow();
    expect(assertUuid('11111111-1111-4111-8111-111111111111', 'clinicId')).toBe(
      '11111111-1111-4111-8111-111111111111',
    );
  });

  it('rejects unsafe avatar URLs (javascript:, data:, untrusted external hosts)', () => {
    expect(isSafeAvatarUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeAvatarUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeAvatarUrl('//evil.example/a.png')).toBe(false);
    expect(isSafeAvatarUrl('https://evil.example/avatar.png')).toBe(false);
    expect(isSafeAvatarUrl('/avatars/staff-1.png')).toBe(true);
    expect(isSafeAvatarUrl('https://demo.supabase.co/storage/v1/object/public/avatar.png')).toBe(true);
  });

  it('blocks SVG uploads and spoofed MIME signatures via binary magic bytes', async () => {
    const svgFile = new File(['<svg onload="alert(1)"/>'], 'logo.svg', { type: 'image/svg+xml' });
    expect(validateFile(svgFile, 'clinic-logos')).not.toBeNull();

    const fakePng = new File(['<script>alert(1)</script>'], 'fake.png', { type: 'image/png' });
    expect(await validateFileSignature(fakePng, 'clinic-logos')).toContain('PNG signature');

    const validPngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const realPng = new File([validPngBytes], 'logo.png', { type: 'image/png' });
    expect(await validateFileSignature(realPng, 'clinic-logos')).toBeNull();
  });

  it('enforces progressive brute-force lockout after 5 failed login attempts', async () => {
    mocks.signInWithPassword.mockResolvedValue({ data: { session: null }, error: { message: 'Invalid login' } });

    const req = new NextRequest('http://localhost:3000/api/auth/login', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
        'x-forwarded-for': '203.0.113.50',
      },
      body: JSON.stringify({ email: 'doctor@clinic.lb', password: 'wrong-password' }),
    });

    for (let i = 0; i < 5; i += 1) {
      const attempt = await loginPost(req.clone() as NextRequest);
      expect(attempt.status).toBe(401);
    }

    const lockedResponse = await loginPost(req.clone() as NextRequest);
    expect(lockedResponse.status).toBe(429);
    expect(Number(lockedResponse.headers.get('Retry-After'))).toBeGreaterThan(0);

    // Clearing failures on another IP+email helper behaves properly
    const req2 = new NextRequest('http://localhost:3000/api/auth/login', {
      method: 'POST',
      headers: { 'x-forwarded-for': '198.51.100.10' },
    });
    recordLoginFailure(req2, 'nurse@clinic.lb');
    clearLoginFailures(req2, 'nurse@clinic.lb');
    expect(checkLoginThrottle(req2, 'nurse@clinic.lb').allowed).toBe(true);
  });

  it('enforces permission RBAC on communication settings updates', async () => {
    mocks.requireClinicAccess.mockResolvedValue({
      supabase: {},
      clinicId: '11111111-1111-4111-8111-111111111111',
      role: 'nurse',
    });

    const res = await commSettingsPut(
      new NextRequest('http://localhost:3000/api/communication/settings', {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost:3000',
        },
        body: JSON.stringify({ send_status_sms: true }),
      }),
    );
    expect(res.status).toBe(403);
  });
});
