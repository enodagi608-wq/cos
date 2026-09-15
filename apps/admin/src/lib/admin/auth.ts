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
  role: PlatformRole;
}

export async function getAdminUser(): Promise<AdminSession | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: memberships } = await supabase
    .from('clinic_users')
    .select('role')
    .eq('user_id', user.id);

  const role = (memberships ?? []).map((m) => m.role).find(isPlatformRole) as
    | PlatformRole
    | undefined;
  if (!role) return null;

  return { supabase, user: { id: user.id, email: user.email }, role };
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
