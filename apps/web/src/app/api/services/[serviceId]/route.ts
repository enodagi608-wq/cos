export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess, parseBody } from '@/lib/api/utils';
import { assertSameOrigin, assertUuid } from '@/lib/api/security';
import { can, type UserRole } from '@/lib/permissions/roles';
import { serviceUpdateSchema } from '@/lib/validators/service';
import { fromZodError, forbidden, internalError } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ serviceId: string }> },
) {
  try {
    const { serviceId } = await params;
    assertUuid(serviceId, 'service ID');
    const { supabase, clinicId } = await requireClinicAccess();

    const { data: service, error } = await supabase
      .from('services')
      .select('*, category:service_categories!inner(name, name_ar, color)')
      .eq('id', serviceId)
      .eq('clinic_id', clinicId)
      .is('deleted_at', null)
      .single();

    if (error || !service) {
      return NextResponse.json({ code: 'NOT_FOUND', message: 'Service not found' }, { status: 404 });
    }

    return NextResponse.json(service);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ serviceId: string }> },
) {
  try {
    assertSameOrigin(request);
    const { serviceId } = await params;
    assertUuid(serviceId, 'service ID');
    const { supabase, clinicId, role } = await requireClinicAccess();

    if (!can(role as UserRole).manage('service')) {
      return forbidden('Only owner or manager can update services');
    }

    const body = await parseBody<Record<string, unknown>>(request);
    const parsed = serviceUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const { data: oldService } = await supabase
      .from('services')
      .select('*')
      .eq('id', serviceId)
      .eq('clinic_id', clinicId)
      .is('deleted_at', null)
      .single();

    if (!oldService) {
      return NextResponse.json({ code: 'NOT_FOUND', message: 'Service not found' }, { status: 404 });
    }

    const { data: updatedService, error } = await supabase
      .from('services')
      .update(parsed.data)
      .eq('id', serviceId)
      .eq('clinic_id', clinicId)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to update service' }, { status: 500 });
    }

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'UPDATE',
      entity_type: 'service',
      entity_id: serviceId,
      old_values: oldService,
      new_values: parsed.data as Record<string, unknown>,
    });

    return NextResponse.json(updatedService);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ serviceId: string }> },
) {
  try {
    assertSameOrigin(request);
    const { serviceId } = await params;
    assertUuid(serviceId, 'service ID');
    const { supabase, clinicId, role } = await requireClinicAccess();

    if (!can(role as UserRole).manage('service')) {
      return forbidden('Only owner or manager can delete services');
    }

    const { data: oldService } = await supabase
      .from('services')
      .select('*')
      .eq('id', serviceId)
      .eq('clinic_id', clinicId)
      .is('deleted_at', null)
      .single();

    if (!oldService) {
      return NextResponse.json({ code: 'NOT_FOUND', message: 'Service not found' }, { status: 404 });
    }

    const { error } = await supabase
      .from('services')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', serviceId)
      .eq('clinic_id', clinicId);

    if (error) {
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to delete service' }, { status: 500 });
    }

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'DELETE',
      entity_type: 'service',
      entity_id: serviceId,
      old_values: oldService,
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
