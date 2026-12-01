import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin/auth';
import { badRequest } from '@/lib/admin/errors';

export const runtime = 'nodejs';

function validateBrowserMutation(request: NextRequest): NextResponse | null {
  if (request.headers.get('sec-fetch-site') === 'cross-site') {
    return NextResponse.json({ code: 'FORBIDDEN', message: 'Cross-origin request rejected' }, { status: 403 });
  }
  if (!(request.headers.get('content-type') ?? '').toLowerCase().includes('application/json')) {
    return badRequest('Content-Type must be application/json');
  }
  const origin = request.headers.get('origin');
  if (origin) {
    try {
      if (new URL(origin).origin !== new URL(request.url).origin) {
        return NextResponse.json({ code: 'FORBIDDEN', message: 'Cross-origin request rejected' }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ code: 'FORBIDDEN', message: 'Invalid request origin' }, { status: 403 });
    }
  }
  return null;
}

const categorySchema = z.enum([
  'patient_demographics',
  'clinical_profile',
  'appointments',
  'clinical_notes',
  'document_metadata',
]);

const createRequestSchema = z.object({
  clinic_id: z.string().uuid(),
  patient_id: z.string().uuid(),
  support_ticket_id: z.string().uuid().nullable().optional(),
  reason: z.string().trim().min(1).max(500),
  categories: z.array(categorySchema).min(1).max(5).refine(
    (categories) => new Set(categories).size === categories.length,
    'Categories cannot be repeated',
  ),
  starts_at: z.string().datetime().optional(),
  expires_at: z.string().datetime().optional(),
});

export async function GET() {
  try {
    const { supabase, internalUserId, role } = await requireAdmin();
    if (role !== 'support') {
      return NextResponse.json({ code: 'FORBIDDEN', message: 'Support access tools require an active support identity' }, { status: 403 });
    }
    const [requestResult, clinicsResult, grantsResult] = await Promise.all([
      supabase
        .from('support_access_requests')
        .select('id, clinic_id, patient_id, support_ticket_id, reason, requested_categories, requested_actions, read_only, starts_at, expires_at, status, approved_at, decided_at, created_at')
        .eq('requester_user_id', internalUserId)
        .order('created_at', { ascending: false })
        .limit(50),
      supabase
        .from('clinics')
        .select('id, name, status')
        .is('deleted_at', null)
        .order('name', { ascending: true })
        .limit(500),
      supabase
        .from('support_access_grants')
        .select('id, request_id, clinic_id, categories, actions, starts_at, expires_at, revoked_at')
        .eq('support_user_id', internalUserId)
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

    if (requestResult.error || clinicsResult.error || grantsResult.error) return badRequest('Unable to load support request metadata');
    const grantsByRequest = new Map((grantsResult.data ?? []).map((grant) => [grant.request_id, grant]));
    const data = (requestResult.data ?? []).map((supportRequest) => ({
      ...supportRequest,
      grant: grantsByRequest.get(supportRequest.id) ?? null,
    }));
    return NextResponse.json({ data, clinics: clinicsResult.data ?? [] }, {
      headers: { 'Cache-Control': 'no-store, private' },
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const requestError = validateBrowserMutation(request);
    if (requestError) return requestError;
    const { supabase, role } = await requireAdmin();
    if (role !== 'support') {
      return NextResponse.json({ code: 'FORBIDDEN', message: 'Support access tools require an active support identity' }, { status: 403 });
    }
    const body = await request.json().catch(() => null);
    const parsed = createRequestSchema.safeParse(body);
    if (!parsed.success) return badRequest('Invalid support request');

    const now = Date.now();
    const startsAt = parsed.data.starts_at ?? new Date(now).toISOString();
    const expiresAt = parsed.data.expires_at ?? new Date(now + 30 * 60_000).toISOString();
    const { data: rateAllowed, error: rateError } = await supabase.rpc('consume_privacy_operation_rate_limit', {
      p_operation: 'admin_support_request',
    });
    if (rateError) return badRequest('Unable to validate the support request rate limit');
    if (!rateAllowed) return NextResponse.json({ code: 'RATE_LIMITED', message: 'Support request limit reached for today' }, { status: 429 });

    const { data: requestId, error } = await supabase.rpc('create_support_access_request', {
      p_clinic_id: parsed.data.clinic_id,
      p_patient_id: parsed.data.patient_id,
      p_support_ticket_id: parsed.data.support_ticket_id ?? null,
      p_reason: parsed.data.reason,
      p_categories: parsed.data.categories,
      p_actions: ['read'],
      p_starts_at: startsAt,
      p_expires_at: expiresAt,
    });

    if (error || !requestId) return badRequest('Unable to create support request');
    return NextResponse.json({ data: { id: requestId, status: 'pending' } }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
