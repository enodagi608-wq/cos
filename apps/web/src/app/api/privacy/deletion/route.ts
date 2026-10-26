import { NextRequest, NextResponse } from 'next/server';
import { hasRecentAuthentication, parseBody, requireClinicAccess } from '@/lib/api/utils';
import { badRequest, forbidden, internalError, tooManyRequests, unauthorized } from '@/lib/api/errors';
import { assertJsonRequest, assertSameOrigin } from '@/lib/api/security';
import { writeAuditLog } from '@/lib/audit';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const { supabase, clinicId, role } = await requireClinicAccess();
    if (role !== 'owner') return forbidden('Clinic owner access required');
    const [requestResult, eventResult] = await Promise.all([
      supabase.from('clinic_deletion_requests')
        .select('id, reason_code, status, requested_at, updated_at, completed_at, attempt_count, progress, retention_summary')
        .eq('clinic_id', clinicId)
        .order('requested_at', { ascending: false })
        .limit(20),
      supabase.from('clinic_deletion_events')
        .select('id, request_id, event_type, from_status, to_status, details, created_at')
        .eq('clinic_id', clinicId)
        .order('created_at', { ascending: false })
        .limit(100),
    ]);
    if (requestResult.error || eventResult.error) return internalError();
    return NextResponse.json({ requests: requestResult.data ?? [], history: eventResult.data ?? [] }, {
      headers: { 'Cache-Control': 'no-store, private' },
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

export async function POST(request: NextRequest) {
  try {
    assertJsonRequest(request);
    assertSameOrigin(request);
    const { supabase, clinicId, internalUserId, role } = await requireClinicAccess();
    if (role !== 'owner') return forbidden('Clinic owner access required');
    if (!(await hasRecentAuthentication(supabase))) return unauthorized('Sign in again before requesting clinic deletion');

    const body = await parseBody<{ clinic_name_confirmation?: unknown; reason_code?: unknown }>(request);
    if (typeof body.clinic_name_confirmation !== 'string' || !body.clinic_name_confirmation.trim()) {
      return badRequest('Type the clinic name to confirm this request');
    }
    if (!['clinic_closure', 'provider_change', 'other'].includes(String(body.reason_code))) {
      return badRequest('Select a valid deletion request reason');
    }

    const { data: clinic, error: clinicError } = await supabase
      .from('clinics').select('name').eq('id', clinicId).maybeSingle();
    if (clinicError || !clinic) return internalError();
    if (body.clinic_name_confirmation.trim() !== clinic.name) {
      return badRequest('The confirmation name does not match this clinic');
    }

    const { data: allowed, error: limitError } = await supabase.rpc('consume_privacy_operation_rate_limit', {
      p_operation: 'clinic_deletion_request',
    });
    if (limitError) return internalError('Deletion request rate limit could not be checked');
    if (!allowed) return tooManyRequests('A deletion request has already been created during the last 24 hours');

    const { data, error } = await supabase.from('clinic_deletion_requests').insert({
      clinic_id: clinicId,
      requested_by_user_id: internalUserId,
      reason_code: body.reason_code,
      status: 'pending_legal_review',
    }).select('id, status, reason_code, requested_at, progress, retention_summary').single();

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json({ code: 'CONFLICT', message: 'An open deletion request already exists for this clinic' }, { status: 409 });
      }
      return internalError();
    }

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'CREATE',
      entity_type: 'clinic_deletion_request',
      entity_id: data.id,
      new_values: { reason_code: body.reason_code, status: data.status },
    });

    return NextResponse.json({
      request: data,
      message: 'The deletion request is recorded and awaiting legal and retention review. No clinic data has been deleted.',
    }, { status: 202, headers: { 'Cache-Control': 'no-store, private' } });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
