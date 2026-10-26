export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireClinicAccess, parseBody } from '@/lib/api/utils';
import { patientUpdateSchema } from '@/lib/validators/patient';
import { fromZodError, notFound } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ patientId: string }> },
) {
  const { patientId } = await params;
  const { supabase, clinicId, role } = await requireClinicAccess();

  if (role === 'receptionist') {
    const { data, error } = await supabase.rpc('list_reception_patient_directory', {
      p_clinic_id: clinicId,
      p_search: null,
      p_status: 'all',
      p_offset: 0,
      p_limit: 1,
      p_patient_ids: [patientId],
    });
    const patient = data?.data?.[0];
    if (error || !patient) return notFound('Patient not found');
    return NextResponse.json(patient, { headers: { 'Cache-Control': 'no-store, private' } });
  }

  const { data: patient, error } = await supabase
    .from('patients')
    .select('*')
    .eq('id', patientId)
    .eq('clinic_id', clinicId)
    .is('deleted_at', null)
    .single();

  if (error || !patient) {
    return notFound('Patient not found');
  }

  return NextResponse.json(patient);
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ patientId: string }> },
) {
  const { patientId } = await params;
  const { supabase, clinicId, role } = await requireClinicAccess();

  if (role === 'receptionist') {
    const body = await parseBody<Record<string, unknown>>(request);
    const limitedSchema = z.object({
      name: z.string().trim().min(1).max(200).optional(),
      phone: z.union([z.string().max(50), z.null()]).optional(),
      email: z.union([z.string().email().max(320), z.literal(''), z.null()]).optional(),
      status: z.enum(['active', 'inactive']).optional(),
    }).strict().refine((value) => Object.keys(value).length > 0, 'At least one directory field is required');
    const limited = limitedSchema.safeParse(body);
    if (!limited.success) return fromZodError(limited.error);

    const { data: updated, error } = await supabase.rpc('update_reception_patient', {
      p_clinic_id: clinicId,
      p_patient_id: patientId,
      p_changes: limited.data,
    });
    if (error?.code === 'P0002' || !updated) return notFound('Patient not found');
    if (error) return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Patient update failed' }, { status: 500 });
    await writeAuditLog({
      clinic_id: clinicId,
      action: 'UPDATE',
      entity_type: 'patient',
      entity_id: patientId,
      new_values: { fields: Object.keys(limited.data), redacted: true },
    });
    return NextResponse.json(updated);
  }

  const { data: existing } = await supabase
    .from('patients')
    .select('*')
    .eq('id', patientId)
    .eq('clinic_id', clinicId)
    .is('deleted_at', null)
    .single();

  if (!existing) {
    return notFound('Patient not found');
  }

  const body = await parseBody<Record<string, unknown>>(request);
  const parsed = patientUpdateSchema.safeParse(body);

  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  const { data: updated, error } = await supabase
    .from('patients')
    .update(parsed.data)
    .eq('id', patientId)
    .eq('clinic_id', clinicId)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: error.message }, { status: 500 });
  }

  await writeAuditLog({
    clinic_id: clinicId,
    action: 'UPDATE',
    entity_type: 'patient',
    entity_id: patientId,
    old_values: existing,
    new_values: parsed.data as Record<string, unknown>,
  });

  return NextResponse.json(updated);
}

export async function DELETE() {
  return NextResponse.json(
    { code: 'METHOD_NOT_ALLOWED', message: 'Patient records cannot be deleted.' },
    { status: 405 },
  );
}
