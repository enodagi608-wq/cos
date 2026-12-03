import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: null } }),
    },
  }),
}));

import { isPublicPath, middleware } from './middleware';

describe('web route access', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';
  });

  it.each([
    '/',
    '/search',
    '/pricing',
    '/manifest.webmanifest',
    '/sw.js',
    '/offline',
    '/clinic/example-clinic',
    '/clinic/example-clinic/book',
    '/booking/confirmed',
    '/login',
    '/register',
    '/patient/login',
  ])('allows public route %s without a session', async (pathname) => {
    expect(isPublicPath(pathname)).toBe(true);
    const response = await middleware(new NextRequest(`https://cos.example${pathname}`));

    expect(response.headers.get('location')).toBeNull();
  });

  it('removes a locale prefix without redirecting visitors to login', async () => {
    const response = await middleware(new NextRequest('https://cos.example/en/search'));

    expect(response.headers.get('location')).toBe('https://cos.example/search');
    expect(response.cookies.get('NEXT_LOCALE')?.value).toBe('en');
  });

  it('redirects protected service routes to login and preserves the intended destination', async () => {
    const response = await middleware(new NextRequest('https://cos.example/dashboard'));

    expect(response.headers.get('location')).toBe(
      'https://cos.example/login?redirect=%2Fdashboard',
    );
    expect(isPublicPath('/dashboard')).toBe(false);
  });
});
