import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess, parseBody } from '@/lib/api/utils';
import { badRequest, forbidden, internalError } from '@/lib/api/errors';
import { assertJsonRequest, assertSameOrigin } from '@/lib/api/security';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const { supabase, clinicId, role } = await requireClinicAccess();
    if (role !== 'owner') return forbidden('Clinic owner access required');

    const [requestsResult, grantsResult, eventsResult, staffResult] = await Promise.all([
      supabase
        .from('support_access_requests')
        .select('id, patient_id, support_ticket_id, reason, requested_categories, requested_actions, read_only, starts_at, expires_at, status, approved_at, decided_at, created_at')
        .eq('clinic_id', clinicId)
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('support_access_grants')
        .select('id, request_id, categories, actions, read_only, starts_at, expires_at, approved_at, revoked_at, last_used_at')
        .eq('clinic_id', clinicId)
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('support_access_audit_events')
        .select('id, request_id, grant_id, actor_user_id, support_user_id, event_type, categories, resource_type, resource_id, details, created_at')
        .eq('clinic_id', clinicId)
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('clinic_users')
        .select('user_id, role, is_owner, status, invited_at, joined_at, created_at')
        .eq('clinic_id', clinicId)
        .order('created_at', { ascending: true })
        .limit(200),
    ]);

    if (requestsResult.error || grantsResult.error || eventsResult.error || staffResult.error) {
      return internalError();
    }
    return NextResponse.json({
      requests: requestsResult.data ?? [],
      grants: grantsResult.data ?? [],
      history: eventsResult.data ?? [],
      staff: staffResult.data ?? [],
    }, { headers: { 'Cache-Control': 'no-store, private' } });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

export async function POST(request: NextRequest) {
  try {
    assertJsonRequest(request);
    assertSameOrigin(request);
    const { clinicId, role } = await requireClinicAccess();
    if (role !== 'owner') return forbidden('Clinic owner access required');

    const body = await parseBody<{ request_id?: unknown; approve?: unknown }>(request);
    if (typeof body.request_id !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.request_id)) {
      return badRequest('A valid request ID is required');
    }
    if (typeof body.approve !== 'boolean') return badRequest('Decision must be approve or reject');

    const { supabase } = await requireClinicAccess(clinicId);
    const { data, error } = await supabase.rpc('decide_support_access_request', {
      p_request_id: body.request_id,
      p_approve: body.approve,
    });
    if (error || !data) return forbidden('Unable to decide this support request');
    return NextResponse.json({ data }, { headers: { 'Cache-Control': 'no-store, private' } });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
