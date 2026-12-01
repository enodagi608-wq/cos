import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const PLATFORM_ROLES = ['super_admin', 'support'] as const;

export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export function isPlatformRole(role: string | null | undefined): boolean {
  return role === 'super_admin' || role === 'support';
}

export interface AdminSession {
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>;
  user: { id: string; email?: string | null };
  internalUserId: string;
  role: PlatformRole;
}

const CONFIGURED_ORIGINS = [
  process.env.NEXT_PUBLIC_ADMIN_URL,
  process.env.NEXT_PUBLIC_APP_URL,
  process.env.NEXT_PUBLIC_SITE_URL,
  process.env.ALLOWED_ORIGIN,
  'http://localhost:3001',
]
  .filter((value): value is string => Boolean(value && value.trim()))
  .map((value) => {
    try {
      return new URL(value.trim()).origin;
    } catch {
      return value.trim().replace(/\/$/, '');
    }
  });

const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function isLoopbackOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    return (url.protocol === 'http:' || url.protocol === 'https:') && LOOPBACK_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

function isTrustedOrigin(originHeader: string, requestOrigin?: string): boolean {
  let parsedOrigin: string;
  try {
    parsedOrigin = new URL(originHeader).origin;
  } catch {
    return false;
  }

  if (requestOrigin && parsedOrigin === requestOrigin) return true;
  if (CONFIGURED_ORIGINS.includes(parsedOrigin)) return true;
  return !IS_PRODUCTION && isLoopbackOrigin(parsedOrigin);
}

export function assertAdminOrigin(request: NextRequest): void {
  const secFetchSite = request.headers.get('sec-fetch-site');
  if (secFetchSite === 'cross-site') {
    throw NextResponse.json(
      { code: 'FORBIDDEN', message: 'Cross-origin request rejected' },
      { status: 403 },
    );
  }

  const requestOrigin = request.nextUrl?.origin;
  const origin = request.headers.get('origin');
  if (origin) {
    if (!isTrustedOrigin(origin, requestOrigin)) {
      throw NextResponse.json(
        { code: 'FORBIDDEN', message: 'Cross-origin request rejected' },
        { status: 403 },
      );
    }
    return;
  }

  const referer = request.headers.get('referer');
  if (referer && !isTrustedOrigin(referer, requestOrigin)) {
    throw NextResponse.json(
      { code: 'FORBIDDEN', message: 'Cross-origin request rejected' },
      { status: 403 },
    );
  }
}

export function assertAdminJsonRequest(request: NextRequest): void {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw NextResponse.json(
      { code: 'BAD_REQUEST', message: 'Content-Type must be application/json' },
      { status: 400 },
    );
  }
}

export function sanitizeAdminSearch(input: string | null | undefined, maxLength = 80): string {
  if (!input) return '';
  return input
    .trim()
    .replace(/[,().*%_\\'"`\[\]{};:\n\r\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export async function getAdminUser(): Promise<AdminSession | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: internalUser } = await supabase
    .from('users')
    .select('id')
    .eq('auth_uid', user.id)
    .maybeSingle();
  if (!internalUser) return null;

  const { data: platformStaff } = await supabase
    .from('platform_staff')
    .select('role')
    .eq('user_id', internalUser.id)
    .eq('status', 'active')
    .maybeSingle();

  const role = platformStaff && isPlatformRole(platformStaff.role)
    ? (platformStaff.role as PlatformRole)
    : undefined;
  if (!role) return null;

  return {
    supabase,
    user: { id: user.id, email: user.email },
    internalUserId: internalUser.id,
    role,
  };
}

export async function requireAdmin(): Promise<AdminSession> {
  const session = await getAdminUser();
  if (!session) {
    throw NextResponse.json(
      { code: 'UNAUTHORIZED', message: 'Platform staff authentication required' },
      { status: 401 },
    );
  }
  return session;
}

export async function requireSuperAdmin(): Promise<AdminSession> {
  const session = await requireAdmin();
  if (session.role !== 'super_admin') {
    throw NextResponse.json(
      { code: 'FORBIDDEN', message: 'Super Admin privileges are required for this action' },
      { status: 403 },
    );
  }
  return session;
}
