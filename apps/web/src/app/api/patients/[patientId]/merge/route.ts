export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess, parseBody } from '@/lib/api/utils';
import { patientMergeSchema } from '@/lib/validators/patient';
import { fromZodError, notFound, conflict } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ patientId: string }> },
) {
  const { patientId } = await params;
  const { supabase, clinicId } = await requireClinicAccess();

  const body = await parseBody<Record<string, unknown>>(request);
  const parsed = patientMergeSchema.safeParse(body);

  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  const { source_id, target_id } = parsed.data;

  if (source_id !== patientId && target_id !== patientId) {
    return NextResponse.json(
      { code: 'BAD_REQUEST', message: 'One of source or target must match the patient in the URL.' },
      { status: 400 },
    );
  }

  const [sourceRes, targetRes] = await Promise.all([
    supabase.from('patients').select('*').eq('id', source_id).eq('clinic_id', clinicId).is('deleted_at', null).single(),
    supabase.from('patients').select('*').eq('id', target_id).eq('clinic_id', clinicId).is('deleted_at', null).single(),
  ]);

  if (!sourceRes.data || sourceRes.error) {
    return notFound('Source patient not found');
  }

  if (!targetRes.data || targetRes.error) {
    return notFound('Target patient not found');
  }

  if (sourceRes.data.status === 'inactive') {
    return conflict('Source patient is already inactive. Cannot merge an inactive patient.');
  }

  const relatedTables = [
    'appointments',
    'medical_records',
    'attachments',
    'waitlist',
    'patient_profiles',
    'patient_patient_tags',
  ];

  const mergeErrors: string[] = [];

  for (const table of relatedTables) {
    const { error } = await supabase
      .from(table)
      .update({ patient_id: target_id })
      .eq('patient_id', source_id);

    if (error) {
      mergeErrors.push(`${table}: ${error.message}`);
    }
  }

  if (mergeErrors.length > 0) {
    return NextResponse.json(
      { code: 'MERGE_ERROR', message: 'Failed to transfer some records.', details: mergeErrors },
      { status: 500 },
    );
  }

  const updatedFields: Record<string, unknown> = {};
  const emptyFields = ['phone', 'email', 'national_id', 'insurance_number', 'address', 'city', 'country', 'notes', 'emergency_contact_name', 'emergency_contact_phone', 'emergency_contact_relation'];

  for (const field of emptyFields) {
    const sourceVal = (sourceRes.data as Record<string, unknown>)[field];
    const targetVal = (targetRes.data as Record<string, unknown>)[field];
    if ((!targetVal || targetVal === '') && sourceVal && sourceVal !== '') {
      updatedFields[field] = sourceVal;
    }
  }

  const sourceTags = sourceRes.data.tags as string[] | null;
  const targetTags = targetRes.data.tags as string[] | null;
  if (sourceTags && sourceTags.length > 0) {
    const mergedTags = [...new Set([...(targetTags ?? []), ...sourceTags])];
    updatedFields.tags = mergedTags;
  }

  if (Object.keys(updatedFields).length > 0) {
    const { error: updateError } = await supabase
      .from('patients')
      .update(updatedFields)
      .eq('id', target_id);

    if (updateError) {
      mergeErrors.push(`target_update: ${updateError.message}`);
    }
  }

  const mergedNote = `[System] Merged from patient ${source_id} on ${new Date().toISOString()}.`;
  const { error: sourceUpdateError } = await supabase
    .from('patients')
    .update({
      status: 'inactive',
      notes: `[${new Date().toISOString()}] Merged into patient ${target_id}. ${sourceRes.data.notes ?? ''}`,
    })
    .eq('id', source_id);

  if (sourceUpdateError) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: sourceUpdateError.message }, { status: 500 });
  }

  await writeAuditLog({
    clinic_id: clinicId,
    action: 'UPDATE',
    entity_type: 'patient',
    entity_id: source_id,
    old_values: { status: sourceRes.data.status },
    new_values: { status: 'inactive', merged_into: target_id },
  });

  await writeAuditLog({
    clinic_id: clinicId,
    action: 'UPDATE',
    entity_type: 'patient',
    entity_id: target_id,
    old_values: {},
    new_values: { merged_from: source_id, ...updatedFields, notes: mergedNote },
  });

  const { data: merged, error: fetchError } = await supabase
    .from('patients')
    .select('*')
    .eq('id', target_id)
    .single();

  if (fetchError) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: fetchError.message }, { status: 500 });
  }

  return NextResponse.json(merged);
}
