export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess, parseBody } from '@/lib/api/utils';
import { doctorUpdateSchema } from '@/lib/validators/doctor';
import { fromZodError, notFound } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ doctorId: string }> },
) {
  const { doctorId } = await params;
  const { supabase, clinicId } = await requireClinicAccess();

  const { data: doctor, error } = await supabase
    .from('doctors')
    .select('*, specialties(name)')
    .eq('id', doctorId)
    .eq('clinic_id', clinicId)
    .is('deleted_at', null)
    .single();

  if (error || !doctor) {
    return notFound('Doctor not found');
  }

  return NextResponse.json(doctor);
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ doctorId: string }> },
) {
  const { doctorId } = await params;
  const { supabase, clinicId } = await requireClinicAccess();

  const { data: existing } = await supabase
    .from('doctors')
    .select('*')
    .eq('id', doctorId)
    .eq('clinic_id', clinicId)
    .is('deleted_at', null)
    .single();

  if (!existing) {
    return notFound('Doctor not found');
  }

  const body = await parseBody<Record<string, unknown>>(request);
  const parsed = doctorUpdateSchema.safeParse(body);

  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  const { data: updated, error } = await supabase
    .from('doctors')
    .update(parsed.data)
    .eq('id', doctorId)
    .eq('clinic_id', clinicId)
    .select('*, specialties(name)')
    .single();

  if (error) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: error.message }, { status: 500 });
  }

  await writeAuditLog({
    clinic_id: clinicId,
    action: 'UPDATE',
    entity_type: 'doctor',
    entity_id: doctorId,
    old_values: existing,
    new_values: parsed.data as Record<string, unknown>,
  });

  return NextResponse.json(updated);
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ doctorId: string }> },
) {
  const { doctorId } = await params;
  const { supabase, clinicId, user } = await requireClinicAccess();

  const { data: existing } = await supabase
    .from('doctors')
    .select('*')
    .eq('id', doctorId)
    .eq('clinic_id', clinicId)
    .is('deleted_at', null)
    .single();

  if (!existing) {
    return notFound('Doctor not found');
  }

  const body = await parseBody<{ deletion_reason?: string }>(request).catch(() => ({ deletion_reason: undefined }));
  const deletion_reason = body?.deletion_reason ?? null;

  const { error } = await supabase
    .from('doctors')
    .update({
      deleted_at: new Date().toISOString(),
      deleted_by: user.id,
      deletion_reason,
    })
    .eq('id', doctorId)
    .eq('clinic_id', clinicId);

  if (error) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: error.message }, { status: 500 });
  }

  await writeAuditLog({
    clinic_id: clinicId,
    action: 'DELETE',
    entity_type: 'doctor',
    entity_id: doctorId,
    old_values: { status: existing.status, name: existing.name },
    new_values: { deleted_at: new Date().toISOString(), deleted_by: user.id, deletion_reason },
  });

  return NextResponse.json({ success: true });
}
