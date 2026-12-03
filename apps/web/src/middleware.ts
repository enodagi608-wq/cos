import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';

const publicPaths = [
  'login',
  'register',
  'forgot-password',
  'reset-password',
  'auth',
  'clinic',
  'book',
  'booking',
  'patient',
  'search',
  'pricing',
  'privacy',
  'terms',
  'offline',
];

const PLAN_REQUIRED_PATHS_EXCLUDED = ['/select-plan', '/api/plans', '/api/auth', '/api/logout', '/auth'];

export function isPublicPath(pathname: string): boolean {
  if (pathname === '/' || pathname === '') return true;

  const segments = pathname.split('/').filter(Boolean);
  const basePath = segments[0] && ['ar', 'en'].includes(segments[0]) ? segments[1] : segments[0];
  return publicPaths.includes(basePath || '') ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/sw.js' ||
    pathname === '/icon.svg' ||
    pathname === '/apple-touch-icon.png' ||
    pathname.startsWith('/pwa-') ||
    pathname === '/favicon.ico';
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // If URL has /ar/... or /en/... prefix, redirect to clean path since localePrefix is 'never'
  const localeMatch = pathname.match(/^\/(ar|en)(\/.*)?$/);
  if (localeMatch) {
    const locale = localeMatch[1]!;
    const rest = localeMatch[2] || '/';
    const redirectUrl = new URL(rest, request.url);
    const response = NextResponse.redirect(redirectUrl);
    response.cookies.set('NEXT_LOCALE', locale, { path: '/', sameSite: 'lax' });
    return response;
  }

  let response = NextResponse.next({ request });

  // Ensure NEXT_LOCALE cookie exists
  const localeCookie = request.cookies.get('NEXT_LOCALE')?.value;
  if (!localeCookie) {
    response.cookies.set('NEXT_LOCALE', 'ar', { path: '/', sameSite: 'lax' });
  }

  if (!isPublicPath(pathname)) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('setup', 'pending');
      if (pathname !== '/') {
        loginUrl.searchParams.set('redirect', pathname);
      }
      return NextResponse.redirect(loginUrl);
    }

    const supabase = createServerClient(
      supabaseUrl,
      supabaseAnonKey,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
            cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
            response = NextResponse.next({ request });
            if (!localeCookie) {
              response.cookies.set('NEXT_LOCALE', 'ar', { path: '/', sameSite: 'lax' });
            }
            cookiesToSet.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, options),
            );
          },
        },
      },
    );

    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      const loginUrl = new URL('/login', request.url);
      if (pathname !== '/') {
        loginUrl.searchParams.set('redirect', pathname);
      }
      const redirectResponse = NextResponse.redirect(loginUrl);
      response.cookies.getAll().forEach((cookie) => redirectResponse.cookies.set(cookie));
      return redirectResponse;
    }

    // Enforce mandatory plan selection
    try {
      const { data: userRow } = await supabase
        .from('users')
        .select('registration_status')
        .eq('auth_uid', user.id)
        .maybeSingle();

      const status = userRow?.registration_status;
      if (status === 'plan_pending' || status === 'email_unverified') {
        const isExcluded = PLAN_REQUIRED_PATHS_EXCLUDED.some(
          (excluded) => pathname === excluded || pathname.startsWith(`${excluded}/`),
        );
        if (!isExcluded) {
          const planUrl = new URL('/select-plan', request.url);
          const redirectResponse = NextResponse.redirect(planUrl);
          response.cookies.getAll().forEach((cookie) => redirectResponse.cookies.set(cookie));
          return redirectResponse;
        }
      }
    } catch (e) {
      // Don't block on middleware errors
    }
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next|_vercel|.*\\..*).*)'],
};
