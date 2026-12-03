import { NextRequest, NextResponse } from 'next/server';
import {
  assertAdminJsonRequest,
  assertAdminOrigin,
  requireAdmin,
  requireSuperAdmin,
} from '@/lib/admin/auth';
import { platformSettingsUpdateSchema } from '@/lib/admin/validators';
import { badRequest, fromZodError } from '@/lib/admin/errors';
import { DEFAULT_PLATFORM_SETTINGS } from '@/lib/admin/platform-settings';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const { supabase } = await requireAdmin();
    const { data, error } = await supabase
      .from('platform_settings')
      .select('*')
      .eq('id', 'default')
      .maybeSingle();

    if (error) return badRequest('Unable to load platform settings');
    return NextResponse.json({ data: data ?? DEFAULT_PLATFORM_SETTINGS });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json(
      { code: 'INTERNAL_ERROR', message: 'Failed to load platform settings' },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    assertAdminOrigin(request);
    assertAdminJsonRequest(request);
    const { supabase, internalUserId, user } = await requireSuperAdmin();

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = platformSettingsUpdateSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const payload = {
      id: 'default',
      ...parsed.data,
      updated_by: internalUserId,
    };

    const { data, error } = await supabase
      .from('platform_settings')
      .upsert(payload, { onConflict: 'id' })
      .select('*')
      .single();

    if (error || !data) {
      return badRequest('Unable to save platform settings');
    }

    await supabase.from('platform_events').insert({
      event_type: 'platform_settings_updated',
      severity: 'info',
      message: `Platform CMS & PWA settings updated (${parsed.data.pwa_shortcuts.length} shortcuts, ${parsed.data.managed_services.length} services)`,
      actor_id: user.id,
    });

    return NextResponse.json({ data });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json(
      { code: 'INTERNAL_ERROR', message: 'Failed to save platform settings' },
      { status: 500 },
    );
  }
}
