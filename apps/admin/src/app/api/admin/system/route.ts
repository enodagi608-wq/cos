import { NextRequest, NextResponse } from 'next/server';
import {
  assertAdminJsonRequest,
  assertAdminOrigin,
  requireAdmin,
  requireSuperAdmin,
} from '@/lib/admin/auth';
import { maintenanceSchema, impersonateSchema } from '@/lib/admin/validators';
import { fromZodError, badRequest } from '@/lib/admin/errors';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const { supabase } = await requireAdmin();

    const [statusResult, eventsResult, sessionsResult] = await Promise.all([
      supabase.from('system_status').select('*').order('component'),
      supabase.rpc('list_platform_event_metadata', { p_limit: 100 }),
      supabase.rpc('list_platform_legacy_impersonation_metadata'),
    ]);

    if (statusResult.error || eventsResult.error || sessionsResult.error) {
      return badRequest('Unable to load system metadata');
    }

    return NextResponse.json({
      components: statusResult.data ?? [],
      events: eventsResult.data ?? [],
      sessions: sessionsResult.data ?? [],
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    assertAdminOrigin(request);
    assertAdminJsonRequest(request);
    const { supabase, user } = await requireSuperAdmin();

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = maintenanceSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const now = new Date().toISOString();

    const { data: existing } = await supabase
      .from('system_status')
      .select('id')
      .eq('component', parsed.data.component)
      .maybeSingle();

    let result;
    if (existing) {
      result = await supabase
        .from('system_status')
        .update({
          status: parsed.data.status,
          message: parsed.data.message,
          ends_at: parsed.data.expected_resolution ?? null,
          updated_at: now,
        })
        .eq('id', existing.id)
        .select()
        .single();
    } else {
      result = await supabase
        .from('system_status')
        .insert({
          component: parsed.data.component,
          status: parsed.data.status,
          message: parsed.data.message,
          starts_at: now,
          ends_at: parsed.data.expected_resolution ?? null,
        })
        .select()
        .single();
    }

    if (result.error) return badRequest('Unable to update system status');

    await supabase.from('platform_events').insert({
      event_type: 'system_status_updated',
      severity: parsed.data.status === 'operational' ? 'info' : 'warning',
      message: `Component "${parsed.data.component}" set to ${parsed.data.status}: ${parsed.data.message}`,
      actor_id: user.id,
    });

    return NextResponse.json(result.data);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    assertAdminOrigin(request);
    assertAdminJsonRequest(request);
    const { supabase } = await requireSuperAdmin();

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = impersonateSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    if (parsed.data.action === 'start') {
      return NextResponse.json(
        { code: 'CLINIC_APPROVAL_REQUIRED', message: 'Request clinic-approved support access instead' },
        { status: 403 },
      );
    }

    if (parsed.data.action === 'end') {
      const { error } = await supabase.rpc('manage_impersonation', {
        p_action: 'end',
        p_target_user_id: null,
        p_session_id: null,
        p_reason: null,
      });
      if (error) return badRequest('Unable to end impersonation session');
      return NextResponse.json({ ok: true });
    }

    return badRequest('Unsupported impersonation action');
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
