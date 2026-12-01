export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { assertSameOrigin, assertUuid } from '@/lib/api/security';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { can, type UserRole } from '@/lib/permissions/roles';
import { waitlistSchema } from '@/lib/validators/appointment';
import { fromZodError, badRequest, forbidden, notFound } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

const ALLOWED_WAITLIST_STATUSES = ['waiting', 'notified', 'booked', 'cancelled', 'expired', 'removed'] as const;

export async function GET(request: NextRequest) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();

    const url = new URL(request.url);
    const doctorId = url.searchParams.get('doctor_id');
    const status = url.searchParams.get('status') || 'waiting';
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(url.searchParams.get('page_size') || '20', 10) || 20));

    let query = supabase
      .from('waitlist')
      .select(`
        *,
        doctors:doctor_id (id, name, color),
        patients:patient_id (id, name, phone),
        services:service_id (id, name, name_ar, duration_minutes)
      `, { count: 'exact' })
      .eq('clinic_id', clinicId)
      .eq('status', status)
      .order('created_at', { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);

    if (doctorId) {
      assertUuid(doctorId, 'doctor ID');
      query = query.eq('doctor_id', doctorId);
    }

    const { data, count, error } = await query;
    if (error) return badRequest('Unable to load waitlist');

    return NextResponse.json({ data: data ?? [], total: count ?? 0, page, page_size: pageSize });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    rateLimitOrThrow(request, 'waitlist-create', 30, 60_000);
    const { supabase, clinicId, role } = await requireClinicAccess();

    if (!can(role as UserRole).manage('waitlist') && !can(role as UserRole).manage('appointment')) {
      return forbidden('You do not have permission to manage the waitlist');
    }

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = waitlistSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const { doctor_id, patient_id, service_id, requested_date, priority, notes } = parsed.data;

    const { data, error } = await supabase
      .from('waitlist')
      .insert({
        clinic_id: clinicId,
        doctor_id,
        patient_id,
        service_id,
        requested_date,
        priority,
        notes: notes?.trim() || null,
        status: 'waiting',
      })
      .select()
      .single();

    if (error) return badRequest('Unable to add waitlist entry');

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'CREATE',
      entity_type: 'waitlist',
      entity_id: data.id,
      new_values: parsed.data,
    });

    return NextResponse.json(data, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const { supabase, clinicId, role } = await requireClinicAccess();

    if (!can(role as UserRole).manage('waitlist') && !can(role as UserRole).manage('appointment')) {
      return forbidden('You do not have permission to manage the waitlist');
    }

    const body = (await request.json().catch(() => null)) as { id?: string; status?: string } | null;
    if (!body) return badRequest('Invalid JSON body');

    const { id, status } = body;
    if (!id || !status) return badRequest('id and status are required');
    assertUuid(id, 'waitlist ID');

    if (!ALLOWED_WAITLIST_STATUSES.includes(status as typeof ALLOWED_WAITLIST_STATUSES[number])) {
      return badRequest('Invalid waitlist status');
    }

    const { data: existing } = await supabase
      .from('waitlist')
      .select('*')
      .eq('id', id)
      .eq('clinic_id', clinicId)
      .single();

    if (!existing) return notFound('Waitlist entry not found');

    const { data, error } = await supabase
      .from('waitlist')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('clinic_id', clinicId)
      .select()
      .single();

    if (error) return badRequest('Unable to update waitlist entry');

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'UPDATE',
      entity_type: 'waitlist',
      entity_id: id,
      old_values: { status: existing.status },
      new_values: { status },
    });

    return NextResponse.json(data);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const { supabase, clinicId, role } = await requireClinicAccess();

    if (!can(role as UserRole).manage('waitlist') && !can(role as UserRole).manage('appointment')) {
      return forbidden('You do not have permission to manage the waitlist');
    }

    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    if (!id) return badRequest('id query param is required');
    assertUuid(id, 'waitlist ID');

    const { data: existing } = await supabase
      .from('waitlist')
      .select('id')
      .eq('id', id)
      .eq('clinic_id', clinicId)
      .single();

    if (!existing) return notFound('Waitlist entry not found');

    const { error } = await supabase
      .from('waitlist')
      .update({
        status: 'removed',
      })
      .eq('id', id)
      .eq('clinic_id', clinicId);

    if (error) return badRequest('Unable to remove waitlist entry');

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'DELETE',
      entity_type: 'waitlist',
      entity_id: id,
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
