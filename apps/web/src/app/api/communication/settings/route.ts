export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { assertSameOrigin } from '@/lib/api/security';
import { can, type UserRole } from '@/lib/permissions/roles';
import { reminderSettingsSchema } from '@/lib/validators/communication';
import { fromZodError, badRequest, forbidden } from '@/lib/api/errors';
import { normalizeLeadTimes } from '@/lib/communication/reminders';
import { writeAuditLog } from '@/lib/audit';

export async function GET() {
  try {
    const { supabase, clinicId, role } = await requireClinicAccess();

    if (!can(role as UserRole).manage('communication')) {
      return forbidden('Insufficient permission to view communication settings');
    }

    const { data, error } = await supabase
      .from('clinic_communication_settings')
      .select('*')
      .eq('clinic_id', clinicId)
      .single();

    if (error && error.code !== 'PGRST116') return badRequest('Unable to load communication settings');

    const defaults = {
      id: null,
      clinic_id: clinicId,
      reminder_enabled: true,
      reminder_lead_times: [1440, 120],
      reminder_channels: ['email', 'whatsapp'],
      send_confirmation: true,
      send_cancellation: true,
      send_reschedule: true,
      send_status_sms: true,
      send_status_whatsapp: true,
    };

    return NextResponse.json(data ? { send_status_sms: true, send_status_whatsapp: true, ...data } : defaults);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const { supabase, clinicId, role } = await requireClinicAccess();

    if (!can(role as UserRole).manage('communication')) {
      return forbidden('Insufficient permission to update communication settings');
    }

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = reminderSettingsSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const updates = { ...parsed.data, updated_at: new Date().toISOString() } as Record<string, unknown>;

    if (updates.reminder_lead_times) {
      updates.reminder_lead_times = normalizeLeadTimes(updates.reminder_lead_times as number[]);
    }

    const { data: existing } = await supabase
      .from('clinic_communication_settings')
      .select('id')
      .eq('clinic_id', clinicId)
      .maybeSingle();

    let result: { data: unknown; error: unknown };
    if (existing) {
      result = await supabase.from('clinic_communication_settings').update(updates).eq('id', existing.id).select().single();
    } else {
      result = await supabase
        .from('clinic_communication_settings')
        .insert({ clinic_id: clinicId, ...updates })
        .select()
        .single();
    }

    if (result.error) {
      return badRequest('Unable to update communication settings');
    }

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'UPDATE',
      entity_type: 'communication_settings',
      entity_id: clinicId,
      new_values: parsed.data as Record<string, unknown>,
    });

    return NextResponse.json(result.data);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
