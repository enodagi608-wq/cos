export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { assertJsonRequest, assertSameOrigin } from '@/lib/api/security';
import {
  checkLoginThrottle,
  clearLoginFailures,
  rateLimitOrThrow,
  recordLoginFailure,
} from '@/lib/api/rate-limit';
import { badRequest, internalError, tooManyRequests } from '@/lib/api/errors';

const loginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(256),
});

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    assertJsonRequest(request);
    rateLimitOrThrow(request, 'auth-login-burst', 20, 60_000);

    const body = await request.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest('Invalid email or password format');
    }

    const { email, password } = parsed.data;
    const throttle = checkLoginThrottle(request, email);
    if (!throttle.allowed) {
      const response = tooManyRequests('Too many failed sign-in attempts. Please wait before trying again.');
      response.headers.set('Retry-After', String(throttle.retryAfterSeconds));
      return response;
    }

    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error || !data.session) {
      recordLoginFailure(request, email);
      return NextResponse.json(
        { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' },
        { status: 401 }
      );
    }

    clearLoginFailures(request, email);

    return NextResponse.json({ authenticated: true });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
