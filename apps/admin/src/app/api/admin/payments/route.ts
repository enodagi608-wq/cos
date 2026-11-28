export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/auth';
import { badRequest } from '@/lib/admin/errors';

export async function GET() {
  try {
    const { supabase } = await requireAdmin();

    const [providersResult, attemptsResult, eventsResult] = await Promise.all([
      supabase.from('payment_provider_accounts').select('*').order('provider'),
      supabase
        .from('payment_attempts')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('billing_events')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100),
    ]);

    if (providersResult.error || attemptsResult.error || eventsResult.error) {
      return badRequest(
        providersResult.error?.message ?? attemptsResult.error?.message ?? eventsResult.error?.message ?? 'Query failed',
      );
    }

    return NextResponse.json({
      providers: providersResult.data ?? [],
      attempts: attemptsResult.data ?? [],
      events: eventsResult.data ?? [],
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
