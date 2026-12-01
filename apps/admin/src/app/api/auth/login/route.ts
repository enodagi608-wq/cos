export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { assertAdminJsonRequest, assertAdminOrigin } from '@/lib/admin/auth';
import {
  checkAdminLoginThrottle,
  checkAdminRateLimit,
  clearAdminLoginFailures,
  recordAdminLoginFailure,
} from '@/lib/admin/rate-limit';

const loginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(256),
});

export async function POST(request: NextRequest) {
  try {
    assertAdminOrigin(request);
    assertAdminJsonRequest(request);

    if (!checkAdminRateLimit(request, 'admin-login-burst', 15, 60_000)) {
      return NextResponse.json(
        { code: 'RATE_LIMITED', message: 'Too many sign-in attempts. Please wait before trying again.' },
        { status: 429 },
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { code: 'BAD_REQUEST', message: 'Invalid email or password format' },
        { status: 400 },
      );
    }

    const { email, password } = parsed.data;
    const throttle = checkAdminLoginThrottle(request, email);
    if (!throttle.allowed) {
      const response = NextResponse.json(
        { code: 'RATE_LIMITED', message: 'Too many failed sign-in attempts. Account sign-in temporarily locked.' },
        { status: 429 },
      );
      response.headers.set('Retry-After', String(throttle.retryAfterSeconds));
      return response;
    }

    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error || !data.session || !data.user) {
      recordAdminLoginFailure(request, email);
      return NextResponse.json(
        { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' },
        { status: 401 },
      );
    }

    // Verify user is active platform staff before completing admin sign-in
    const { data: internalUser } = await supabase
      .from('users')
      .select('id')
      .eq('auth_uid', data.user.id)
      .maybeSingle();

    const { data: platformStaff } = internalUser
      ? await supabase
          .from('platform_staff')
          .select('role')
          .eq('user_id', internalUser.id)
          .eq('status', 'active')
          .maybeSingle()
      : { data: null };

    if (!platformStaff || (platformStaff.role !== 'super_admin' && platformStaff.role !== 'support')) {
      await supabase.auth.signOut().catch(() => {});
      recordAdminLoginFailure(request, email);
      return NextResponse.json(
        { code: 'FORBIDDEN', message: 'Active platform staff privileges are required' },
        { status: 403 },
      );
    }

    clearAdminLoginFailures(request, email);
    return NextResponse.json({ authenticated: true, role: platformStaff.role });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json(
      { code: 'INTERNAL_ERROR', message: 'Unable to sign in right now' },
      { status: 500 },
    );
  }
}
