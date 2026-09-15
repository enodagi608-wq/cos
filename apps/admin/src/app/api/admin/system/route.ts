import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/auth';
import { maintenanceSchema, impersonateSchema } from '@/lib/admin/validators';
import { fromZodError, badRequest } from '@/lib/admin/errors';

export async function GET() {
  try {
    const { supabase } = await requireAdmin();

    const [statusResult, eventsResult, sessionsResult] = await Promise.all([
      supabase.from('system_status').select('*').order('component'),
      supabase.from('platform_events').select('*').order('created_at', { ascending: false }).limit(100),
      supabase
        .from('impersonation_sessions')
        .select('*')
        .order('started_at', { ascending: false })
        .limit(50),
    ]);

    if (statusResult.error || eventsResult.error || sessionsResult.error) {
      return badRequest(
        statusResult.error?.message ?? eventsResult.error?.message ?? sessionsResult.error?.message ?? 'Query failed',
      );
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
    const { supabase, user } = await requireAdmin();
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

    if (result.error) return badRequest(result.error.message);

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
    const { supabase, user } = await requireAdmin();
    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = impersonateSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const now = new Date().toISOString();

    if (parsed.data.action === 'end') {
      const { data: active } = await supabase
        .from('impersonation_sessions')
        .select('id, clinic_id')
        .eq('admin_user_id', user.id)
        .is('ended_at', null)
        .maybeSingle();

      if (active) {
        await supabase
          .from('impersonation_sessions')
          .update({ ended_at: now })
          .eq('id', active.id);

        if (active.clinic_id) {
          await supabase.from('data_access_logs').insert({
            clinic_id: active.clinic_id,
            user_id: user.id,
            action: 'IMPERSONATE_END',
            entity_type: 'impersonation_sessions',
            entity_id: active.id,
            classification: 'sensitive',
            reason: 'Ended impersonation session',
          });
        }
      }
      return NextResponse.json({ ok: true });
    }

    const { data: membership } = await supabase
      .from('clinic_users')
      .select('clinic_id, role')
      .eq('user_id', parsed.data.targetUserId)
      .limit(1)
      .maybeSingle();

    const { data: target } = await supabase
      .from('users')
      .select('id, email')
      .eq('id', parsed.data.targetUserId)
      .maybeSingle();

    if (!target) return badRequest('Target user not found');

    const { data: session, error } = await supabase
      .from('impersonation_sessions')
      .insert({
        admin_user_id: user.id,
        target_user_id: parsed.data.targetUserId,
        clinic_id: membership?.clinic_id ?? null,
        reason: 'Support investigation',
        started_at: now,
      })
      .select()
      .single();

    if (error) return badRequest(error.message);

    if (session.clinic_id) {
      await supabase.from('data_access_logs').insert({
        clinic_id: session.clinic_id,
        user_id: user.id,
        action: 'IMPERSONATE_START',
        entity_type: 'impersonation_sessions',
        entity_id: session.id,
        classification: 'sensitive',
        reason: `Platform staff acting as ${target.email ?? parsed.data.targetUserId}`,
      });
    }

    await supabase.from('platform_events').insert({
      event_type: 'impersonation_started',
      severity: 'warning',
      message: `Impersonation session started for ${target.email ?? parsed.data.targetUserId}`,
      actor_id: user.id,
      clinic_id: session.clinic_id,
    });

    return NextResponse.json({ session }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
