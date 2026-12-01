export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireClinicAccess, parseBody } from '@/lib/api/utils';
import { badRequest, forbidden, fromZodError, notFound } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

const ALLOWED_NOTE_ROLES = new Set([
  'owner',
  'manager',
  'doctor',
  'nurse',
  'receptionist',
  'super_admin',
]);

const patientNotesSchema = z
  .object({
    notes: z.string().max(2000),
  })
  .strict();

function isValidUuid(value: string): boolean {
  return z.string().uuid().safeParse(value).success;
}

function isMissingRelationError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === '42P01' || error.code === 'PGRST205' || Boolean(error.message?.includes('patient_notes'));
}

async function verifyPatientInClinic(
  supabase: Awaited<ReturnType<typeof requireClinicAccess>>['supabase'],
  clinicId: string,
  role: string,
  patientId: string,
): Promise<{ exists: boolean; fallbackNotes?: string | null }> {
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
    if (error || !patient) return { exists: false };
    return { exists: true };
  }

  const { data: patient, error } = await supabase
    .from('patients')
    .select('id, notes')
    .eq('id', patientId)
    .eq('clinic_id', clinicId)
    .is('deleted_at', null)
    .maybeSingle();

  if (error || !patient) return { exists: false };
  return { exists: true, fallbackNotes: patient.notes ?? null };
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ patientId: string }> },
) {
  try {
    const { patientId } = await params;
    if (!isValidUuid(patientId)) return badRequest('Invalid patient ID');

    const { supabase, clinicId, role } = await requireClinicAccess();
    if (!ALLOWED_NOTE_ROLES.has(role)) {
      return await forbidden('You do not have permission to view patient notes');
    }

    const patientCheck = await verifyPatientInClinic(supabase, clinicId, role, patientId);
    if (!patientCheck.exists) return notFound('Patient not found');

    const { data: noteRow, error } = await supabase
      .from('patient_notes')
      .select('notes, updated_at, updated_by')
      .eq('clinic_id', clinicId)
      .eq('patient_id', patientId)
      .maybeSingle();

    if (error) {
      if (isMissingRelationError(error)) {
        return NextResponse.json(
          {
            patient_id: patientId,
            notes: role === 'receptionist' ? '' : (patientCheck.fallbackNotes ?? ''),
            updated_at: null,
          },
          { headers: { 'Cache-Control': 'no-store, private' } },
        );
      }
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to load patient notes' }, { status: 500 });
    }

    return NextResponse.json(
      {
        patient_id: patientId,
        notes: noteRow?.notes ?? (role === 'receptionist' ? '' : (patientCheck.fallbackNotes ?? '')),
        updated_at: noteRow?.updated_at ?? null,
      },
      { headers: { 'Cache-Control': 'no-store, private' } },
    );
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ patientId: string }> },
) {
  try {
    const { patientId } = await params;
    if (!isValidUuid(patientId)) return badRequest('Invalid patient ID');

    const { supabase, clinicId, role, internalUserId } = await requireClinicAccess();
    if (!ALLOWED_NOTE_ROLES.has(role)) {
      return await forbidden('You do not have permission to update patient notes');
    }

    const body = await parseBody<Record<string, unknown>>(request);
    const parsed = patientNotesSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const patientCheck = await verifyPatientInClinic(supabase, clinicId, role, patientId);
    if (!patientCheck.exists) return notFound('Patient not found');

    const normalizedNotes = parsed.data.notes.trim();
    const nowIso = new Date().toISOString();

    const { data: saved, error } = await supabase
      .from('patient_notes')
      .upsert(
        {
          clinic_id: clinicId,
          patient_id: patientId,
          notes: normalizedNotes,
          updated_by: internalUserId ?? null,
          updated_at: nowIso,
        },
        { onConflict: 'clinic_id,patient_id' },
      )
      .select('notes, updated_at')
      .single();

    if (error) {
      if (isMissingRelationError(error) && role !== 'receptionist') {
        const { error: fallbackError } = await supabase
          .from('patients')
          .update({ notes: normalizedNotes || null, updated_at: nowIso })
          .eq('id', patientId)
          .eq('clinic_id', clinicId);

        if (fallbackError) {
          return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to save patient notes' }, { status: 500 });
        }

        await writeAuditLog({
          clinic_id: clinicId,
          action: 'UPDATE',
          entity_type: 'patient_notes',
          entity_id: patientId,
          new_values: { fields: ['notes'], redacted: true },
        });

        return NextResponse.json({
          patient_id: patientId,
          notes: normalizedNotes,
          updated_at: nowIso,
        });
      }
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to save patient notes' }, { status: 500 });
    }

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'UPDATE',
      entity_type: 'patient_notes',
      entity_id: patientId,
      new_values: { fields: ['notes'], redacted: true },
    });

    return NextResponse.json({
      patient_id: patientId,
      notes: saved.notes,
      updated_at: saved.updated_at,
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
