export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess, parseBody } from '@/lib/api/utils';
import { assertSameOrigin, assertUuid } from '@/lib/api/security';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { clinicSettingsSchema } from '@/lib/validators/clinic';
import { fromZodError, forbidden, internalError } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';
import { LEBANON_COUNTRY_NAME, LEBANON_TIMEZONE, findLebanonArea } from '@/lib/lebanon/areas';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ clinicId: string }> },
) {
  try {
    const { clinicId } = await params;
    assertUuid(clinicId, 'clinic ID');
    const { supabase } = await requireClinicAccess(clinicId);

    const { data: clinic, error } = await supabase
      .from('clinics')
      .select('*')
      .eq('id', clinicId)
      .single();

    if (error || !clinic) {
      return NextResponse.json({ code: 'NOT_FOUND', message: 'Clinic not found' }, { status: 404 });
    }

    return NextResponse.json(clinic);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ clinicId: string }> },
) {
  try {
    assertSameOrigin(request);
    rateLimitOrThrow(request, 'clinic-update', 20, 60_000);

    const { clinicId } = await params;
    assertUuid(clinicId, 'clinic ID');
    const { supabase, role } = await requireClinicAccess(clinicId);

    if (role !== 'owner' && role !== 'manager') {
      return forbidden('Only owner or manager can update clinic settings');
    }

    const body = await parseBody<Record<string, unknown>>(request);
    const parsed = clinicSettingsSchema.safeParse(body);

    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const areaInfo = findLebanonArea(parsed.data.area || parsed.data.city);
    const updatePayload = {
      ...parsed.data,
      country: LEBANON_COUNTRY_NAME,
      timezone: parsed.data.timezone === LEBANON_TIMEZONE ? parsed.data.timezone : LEBANON_TIMEZONE,
      map_lat: parsed.data.map_lat ?? areaInfo?.lat ?? null,
      map_lng: parsed.data.map_lng ?? areaInfo?.lng ?? null,
    };

    const { data: oldClinic } = await supabase
      .from('clinics')
      .select('*')
      .eq('id', clinicId)
      .single();

    const { data: updatedClinic, error } = await supabase
      .from('clinics')
      .update(updatePayload)
      .eq('id', clinicId)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to update clinic settings' }, { status: 500 });
    }

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'UPDATE',
      entity_type: 'clinic',
      entity_id: clinicId,
      old_values: oldClinic ?? undefined,
      new_values: updatePayload as Record<string, unknown>,
    });

    return NextResponse.json(updatedClinic);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
