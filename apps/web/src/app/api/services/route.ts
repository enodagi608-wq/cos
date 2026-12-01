export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess, parseBody } from '@/lib/api/utils';
import { assertSameOrigin } from '@/lib/api/security';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { can, type UserRole } from '@/lib/permissions/roles';
import { serviceSchema } from '@/lib/validators/service';
import { fromZodError, forbidden, internalError } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

export async function GET(request: NextRequest) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();

    const { searchParams } = new URL(request.url);
    const categoryId = searchParams.get('category_id');
    const isActive = searchParams.get('is_active');
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(500, Math.max(1, parseInt(searchParams.get('page_size') || '50', 10) || 50));

    let query = supabase
      .from('services')
      .select('*, category:service_categories!inner(name, name_ar, color)', { count: 'exact' })
      .eq('clinic_id', clinicId)
      .is('deleted_at', null);

    if (categoryId) {
      query = query.eq('category_id', categoryId);
    }

    if (isActive !== null) {
      query = query.eq('is_active', isActive === 'true');
    }

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data: services, error, count } = await query
      .order('name', { ascending: true })
      .range(from, to);

    if (error) {
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to load services' }, { status: 500 });
    }

    return NextResponse.json({ data: services, total: count ?? 0, page, page_size: pageSize });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    rateLimitOrThrow(request, 'services-create', 30, 60_000);

    const { supabase, clinicId, role } = await requireClinicAccess();
    if (!can(role as UserRole).manage('service')) {
      return forbidden('Only owner or manager can manage services');
    }

    const body = await parseBody<Record<string, unknown>>(request);
    const parsed = serviceSchema.safeParse(body);

    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const { data: service, error } = await supabase
      .from('services')
      .insert({ ...parsed.data, clinic_id: clinicId })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to create service' }, { status: 500 });
    }

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'CREATE',
      entity_type: 'service',
      entity_id: service.id,
      new_values: parsed.data as Record<string, unknown>,
    });

    return NextResponse.json(service, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
