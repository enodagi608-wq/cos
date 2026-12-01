export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess, parseBody } from '@/lib/api/utils';
import { assertSameOrigin } from '@/lib/api/security';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { can, type UserRole } from '@/lib/permissions/roles';
import { doctorSchema } from '@/lib/validators/doctor';
import { fromZodError, forbidden, internalError } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';
import { enforceQuota, trackUsage, QuotaExceededError } from '@/lib/billing/enforce';

export async function GET(request: NextRequest) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);
    const pageSize = Math.min(500, Math.max(1, parseInt(searchParams.get('page_size') ?? '20', 10) || 20));

    let query = supabase
      .from('doctors')
      .select('*, specialties(name)', { count: 'exact' })
      .eq('clinic_id', clinicId)
      .is('deleted_at', null);

    if (status && ['active', 'inactive', 'archived'].includes(status)) {
      query = query.eq('status', status);
    }

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to load doctors' }, { status: 500 });
    }

    return NextResponse.json({ data: data ?? [], total: count ?? 0, page, page_size: pageSize });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    rateLimitOrThrow(request, 'doctors-create', 20, 60_000);

    const { supabase, clinicId, user, role } = await requireClinicAccess();
    if (!can(role as UserRole).manage('doctor')) {
      return forbidden('Only owner or manager can add doctors');
    }

    const body = await parseBody<Record<string, unknown>>(request);
    const parsed = doctorSchema.safeParse(body);

    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    try {
      await enforceQuota(clinicId, 'doctors');
    } catch (quotaError) {
      if (quotaError instanceof QuotaExceededError) {
        return NextResponse.json(
          { code: 'QUOTA_EXCEEDED', message: 'Doctor limit reached for your plan. Upgrade to add more doctors.' },
          { status: 403 },
        );
      }
      throw quotaError;
    }

    const { data: doctor, error } = await supabase
      .from('doctors')
      .insert({ ...parsed.data, clinic_id: clinicId, created_by: user.id })
      .select('*, specialties(name)')
      .single();

    if (error) {
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to create doctor' }, { status: 500 });
    }

    await trackUsage(clinicId, 'doctors');

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'CREATE',
      entity_type: 'doctor',
      entity_id: doctor.id,
      new_values: parsed.data as Record<string, unknown>,
    });

    return NextResponse.json(doctor, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
