import { NextResponse } from 'next/server';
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
    ? platformStaff.role as PlatformRole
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
