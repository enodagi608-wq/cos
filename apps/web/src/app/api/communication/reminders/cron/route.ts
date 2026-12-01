export const runtime = 'nodejs';

import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase/service';
import { processPendingReminders } from '@/lib/communication/process-reminders';

function isAuthorizedCron(request: NextRequest): boolean {
  const configuredSecret = process.env.CRON_SECRET?.trim();
  if (!configuredSecret) return false;

  const authHeader = request.headers.get('authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const headerToken = request.headers.get('x-cron-secret')?.trim() ?? null;
  const provided = bearerToken || headerToken;
  if (!provided) return false;

  const expectedBuf = Buffer.from(configuredSecret);
  const providedBuf = Buffer.from(provided);
  if (expectedBuf.length !== providedBuf.length) return false;
  return timingSafeEqual(expectedBuf, providedBuf);
}

async function handleCron(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ code: 'UNAUTHORIZED', message: 'Unauthorized cron request' }, { status: 401 });
  }

  const url = new URL(request.url);
  const limit = Math.min(
    Math.max(1, parseInt(url.searchParams.get('limit') || '100', 10) || 100),
    100,
  );

  const serviceClient = getServiceClient();
  const result = await processPendingReminders(serviceClient, { limit });
  return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(request: NextRequest) {
  return handleCron(request);
}

export async function POST(request: NextRequest) {
  return handleCron(request);
}
