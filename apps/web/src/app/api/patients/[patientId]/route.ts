import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess, parseBody } from '@/lib/api/utils';
import { patientUpdateSchema } from '@/lib/validators/patient';
import { fromZodError, notFound } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ patientId: string }> },
) {
  const { patientId } = await params;
  const { supabase, clinicId } = await requireClinicAccess();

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
  const { supabase, clinicId } = await requireClinicAccess();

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
