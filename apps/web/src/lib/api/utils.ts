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

  if (clinicId) {
    const { data: membership } = await supabase
      .from('clinic_users')
      .select('role')
      .eq('clinic_id', clinicId)
      .eq('user_id', user.id)
      .eq('status', 'active')
      .single();

    if (!membership) throw await forbidden('No access to this clinic');
    return { supabase, user, role: membership.role };
  }

  const { data: membership } = await supabase
    .from('clinic_users')
    .select('clinic_id, role')
    .eq('user_id', user.id)
    .eq('status', 'active')
    .limit(1)
    .single();

  if (!membership) throw await forbidden('No active clinic membership');
  return { supabase, user, clinicId: membership.clinic_id, role: membership.role };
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
