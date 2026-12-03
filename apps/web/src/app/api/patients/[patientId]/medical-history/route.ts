export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireClinicAccess, parseBody } from '@/lib/api/utils';
import { badRequest, forbidden, fromZodError, notFound } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

const VIEW_ALLOWED_ROLES = new Set([
  'doctor',
  'receptionist',
  'owner',
  'manager',
  'nurse',
  'super_admin',
]);

const EDIT_ALLOWED_ROLES = new Set([
  'doctor',
  'receptionist',
  'super_admin',
]);

const medicalItemSchema = z.string().trim().min(1, 'Item cannot be empty').max(150, 'Item is too long');

const medicalHistorySchema = z
  .object({
    chronic_conditions: z.array(medicalItemSchema).max(50),
    allergies: z.array(medicalItemSchema).max(50),
  })
  .strict();

function isValidUuid(value: string): boolean {
  return z.string().uuid().safeParse(value).success;
}

function normalizeMedicalList(items: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of items) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

async function verifyClinicPatientExists(
  supabase: Awaited<ReturnType<typeof requireClinicAccess>>['supabase'],
  clinicId: string,
  patientId: string,
  role: string,
): Promise<boolean> {
  if (role === 'receptionist') {
    const { data, error } = await supabase.rpc('list_reception_patient_directory', {
      p_clinic_id: clinicId,
      p_search: null,
      p_status: 'all',
      p_offset: 0,
      p_limit: 1,
      p_patient_ids: [patientId],
    });
    if (error) return false;
    const row = (data as { data?: Array<{ id?: string }> } | null)?.data?.[0];
    return Boolean(row?.id === patientId);
  }

  const { data: patient, error: patientError } = await supabase
    .from('patients')
    .select('id')
    .eq('id', patientId)
    .eq('clinic_id', clinicId)
    .is('deleted_at', null)
    .maybeSingle();

  return !patientError && Boolean(patient);
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ patientId: string }> },
) {
  try {
    const { patientId } = await params;
    if (!isValidUuid(patientId)) return badRequest('Invalid patient ID');

    const { supabase, clinicId, role } = await requireClinicAccess();
    if (!VIEW_ALLOWED_ROLES.has(role)) {
      return await forbidden('You do not have permission to view patient medical history');
    }

    const exists = await verifyClinicPatientExists(supabase, clinicId, patientId, role);
    if (!exists) {
      return notFound('Patient not found');
    }

    const { data: profile, error } = await supabase
      .from('patient_profiles')
      .select('patient_id, chronic_conditions, allergies, updated_at')
      .eq('patient_id', patientId)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to load medical history' }, { status: 500 });
    }

    return NextResponse.json(
      {
        patient_id: patientId,
        chronic_conditions: profile?.chronic_conditions ?? [],
        allergies: profile?.allergies ?? [],
        updated_at: profile?.updated_at ?? null,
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

    const { supabase, clinicId, role } = await requireClinicAccess();
    if (!EDIT_ALLOWED_ROLES.has(role)) {
      return await forbidden('Only doctors and receptionists can add or edit patient medical history');
    }

    const body = await parseBody<Record<string, unknown>>(request);
    const parsed = medicalHistorySchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const exists = await verifyClinicPatientExists(supabase, clinicId, patientId, role);
    if (!exists) {
      return notFound('Patient not found');
    }

    const chronicConditions = normalizeMedicalList(parsed.data.chronic_conditions);
    const allergies = normalizeMedicalList(parsed.data.allergies);
    const nowIso = new Date().toISOString();

    const { data: saved, error } = await supabase
      .from('patient_profiles')
      .upsert(
        {
          patient_id: patientId,
          chronic_conditions: chronicConditions,
          allergies,
          updated_at: nowIso,
        },
        { onConflict: 'patient_id' },
      )
      .select('patient_id, chronic_conditions, allergies, updated_at')
      .single();

    if (error || !saved) {
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to save medical history' }, { status: 500 });
    }

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'UPDATE',
      entity_type: 'patient_medical_history',
      entity_id: patientId,
      new_values: {
        chronic_conditions: chronicConditions.map((_, idx) => `item_${idx + 1}`),
        allergies: allergies.map((_, idx) => `item_${idx + 1}`),
      },
    });

    return NextResponse.json(
      {
        patient_id: patientId,
        chronic_conditions: saved.chronic_conditions ?? chronicConditions,
        allergies: saved.allergies ?? allergies,
        updated_at: saved.updated_at ?? nowIso,
      },
      { headers: { 'Cache-Control': 'no-store, private' } },
    );
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
