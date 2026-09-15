import createMiddleware from 'next-intl/middleware';
import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { routing } from './lib/i18n/config';

const intlMiddleware = createMiddleware(routing);

const publicPaths = ['login', 'register', 'forgot-password', 'reset-password', 'clinic', 'book', 'booking', 'patient', 'search'];

function isPublicPath(pathname: string): boolean {
  const segments = pathname.split('/').filter(Boolean);
  const basePath = segments[0] && ['ar', 'en'].includes(segments[0]) ? segments[1] : segments[0];
  return publicPaths.includes(basePath || '') || pathname.startsWith('/_next') || pathname.startsWith('/api');
}

function extractLocale(pathname: string): string {
  const match = pathname.match(/^\/(ar|en)/);
  return match?.[1] || '';
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!isPublicPath(pathname)) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: { getAll: () => request.cookies.getAll() },
      },
    );

    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      const locale = extractLocale(pathname);
      const loginUrl = new URL(`${locale ? '/' + locale : ''}/login`, request.url);
      loginUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  return intlMiddleware(request);
}

export const config = {
  matcher: ['/((?!_next|_vercel|.*\\..*).*)'],
};
