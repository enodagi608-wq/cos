import { NextRequest } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { unauthorized, forbidden, badRequest } from './errors';

export async function requireAuth() {
  const supabase = await createServerSupabaseClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) throw await unauthorized();
  return { supabase, user };
}

export async function requireClinicAccess(clinicId?: string) {
  const { supabase, user } = await requireAuth();

  const { data: internalUser } = await supabase
    .from('users')
    .select('id')
    .eq('auth_uid', user.id)
    .single();

  if (!internalUser) throw await forbidden('No associated internal user');

  if (clinicId) {
    const { data: membership } = await supabase
      .from('clinic_users')
      .select('role')
      .eq('clinic_id', clinicId)
      .eq('user_id', internalUser.id)
      .eq('status', 'active')
      .single();

    if (!membership) throw await forbidden('No access to this clinic');
    return { supabase, user, role: membership.role, clinicId, internalUserId: internalUser.id };
  }

  const { data: membership } = await supabase
    .from('clinic_users')
    .select('clinic_id, role')
    .eq('user_id', internalUser.id)
    .eq('status', 'active')
    .limit(1)
    .single();

  if (!membership) throw await forbidden('No active clinic membership');
  return { supabase, user, clinicId: membership.clinic_id, role: membership.role, internalUserId: internalUser.id };
}

/**
 * Enforce that the caller has one of the allowed roles.
 * Throws 403 if the caller's role is not in the allow-list.
 */
export async function requireRole(allowed: string[]) {
  const { supabase, user } = await requireAuth();
  const { data: internalUser } = await supabase
    .from('users')
    .select('id')
    .eq('auth_uid', user.id)
    .single();
  if (!internalUser) throw await forbidden('No associated internal user');

  const { data: membership } = await supabase
    .from('clinic_users')
    .select('role')
    .eq('user_id', internalUser.id)
    .eq('status', 'active')
    .limit(1)
    .single();

  if (!membership || !allowed.includes(membership.role)) {
    throw await forbidden('Insufficient role permissions');
  }
  return { supabase, user, role: membership.role, internalUserId: internalUser.id };
}

/**
 * Requires a recently authenticated Supabase session for sensitive exports
 * and destructive account requests. Call after requireAuth/requireClinicAccess
 * has validated the access token with Supabase Auth.
 */
export async function hasRecentAuthentication(
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>,
  maxAgeSeconds = 15 * 60,
): Promise<boolean> {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session?.access_token) return false;

  try {
    const payload = session.access_token.split('.')[1];
    if (!payload) return false;
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      auth_time?: unknown;
      amr?: Array<{ method?: unknown; timestamp?: unknown }>;
    };
    const amrTimes = (claims.amr ?? [])
      .filter((entry) => entry.method !== 'token_refresh')
      .map((entry) => Number(entry.timestamp))
      .filter((timestamp) => Number.isFinite(timestamp));
    const authTime = Number(claims.auth_time ?? (amrTimes.length ? Math.max(...amrTimes) : NaN));
    const now = Math.floor(Date.now() / 1000);
    return Number.isFinite(authTime) && authTime <= now + 30 && now - authTime <= maxAgeSeconds;
  } catch {
    return false;
  }
}

export function parseBody<T>(request: NextRequest): Promise<T> {
  return request.json().catch(() => {
    throw badRequest('Invalid JSON body');
  });
}

export function getClientIp(request: NextRequest): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || request.headers.get('x-real-ip')
    || '127.0.0.1';
}
