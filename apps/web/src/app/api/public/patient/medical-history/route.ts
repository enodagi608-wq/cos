export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getServiceClient } from '@/lib/supabase/service';
import { badRequest, fromZodError, internalError, unauthorized } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { assertJsonRequest, assertSameOrigin } from '@/lib/api/security';

const medicalItemSchema = z.string().trim().min(1, 'Item cannot be empty').max(150, 'Item is too long');

const updatePatientMedicalHistorySchema = z
  .object({
    chronic_conditions: z.array(medicalItemSchema).max(50),
    allergies: z.array(medicalItemSchema).max(50),
  })
  .strict();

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

function extractDisplayFileName(fileUrl: string, fileType: string, index: number): string {
  const cleaned = fileUrl.split('?')[0] ?? '';
  const segment = cleaned.split('/').pop() ?? '';
  const extMatch = segment.match(/\.([a-z0-9]{1,10})$/i);
  const ext = extMatch?.[1]?.toLowerCase() ?? (fileType.includes('pdf') ? 'pdf' : 'file');
  return `medical-document-${index + 1}.${ext}`;
}

export async function GET(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'patient-medical-history', 60, 60_000);

    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return unauthorized('Not signed in');

    const serviceClient = getServiceClient();

    const { data: patients, error: patientsError } = await serviceClient
      .from('patients')
      .select('id, clinic_id, name, gender, date_of_birth')
      .eq('auth_uid', user.id)
      .is('deleted_at', null)
      .limit(20);

    if (patientsError) return internalError(patientsError.message);
    if (!patients || patients.length === 0) {
      return unauthorized('No patient account linked');
    }

    const patientIds = patients.map((p) => String(p.id));

    const [profilesRes, recordsRes, attachmentsRes] = await Promise.all([
      serviceClient
        .from('patient_profiles')
        .select(
          'patient_id, blood_type, allergies, chronic_conditions, emergency_contact_name, emergency_contact_phone, insurance_provider, insurance_number, updated_at',
        )
        .in('patient_id', patientIds),
      serviceClient
        .from('medical_records')
        .select(
          'id, clinic_id, patient_id, doctor_id, record_type, title, content, created_at, clinics:clinic_id (id, name), doctors:doctor_id (id, name)',
        )
        .in('patient_id', patientIds)
        .order('created_at', { ascending: false })
        .limit(100),
      serviceClient
        .from('attachments')
        .select(
          'id, clinic_id, patient_id, medical_record_id, file_url, file_type, file_size, created_at, clinics:clinic_id (id, name), medical_records:medical_record_id (id, title)',
        )
        .in('patient_id', patientIds)
        .order('created_at', { ascending: false })
        .limit(100),
    ]);

    if (profilesRes.error) return internalError(profilesRes.error.message);
    if (recordsRes.error) return internalError(recordsRes.error.message);
    if (attachmentsRes.error) return internalError(attachmentsRes.error.message);

    const profiles = (profilesRes.data ?? []) as Array<{
      patient_id: string;
      blood_type: string | null;
      allergies: string[] | null;
      chronic_conditions: string[] | null;
      emergency_contact_name: string | null;
      emergency_contact_phone: string | null;
      insurance_provider: string | null;
      insurance_number: string | null;
      updated_at: string | null;
    }>;

    const allergiesSet = new Set<string>();
    const conditionsSet = new Set<string>();
    let bloodType: string | null = null;
    let emergencyContactName: string | null = null;
    let emergencyContactPhone: string | null = null;
    let insuranceProvider: string | null = null;
    let insuranceNumber: string | null = null;
    let updatedAt: string | null = null;

    for (const profile of profiles) {
      for (const allergy of profile.allergies ?? []) {
        const trimmed = allergy?.trim();
        if (trimmed) allergiesSet.add(trimmed);
      }
      for (const condition of profile.chronic_conditions ?? []) {
        const trimmed = condition?.trim();
        if (trimmed) conditionsSet.add(trimmed);
      }
      if (!bloodType && profile.blood_type) bloodType = profile.blood_type;
      if (!emergencyContactName && profile.emergency_contact_name) {
        emergencyContactName = profile.emergency_contact_name;
      }
      if (!emergencyContactPhone && profile.emergency_contact_phone) {
        emergencyContactPhone = profile.emergency_contact_phone;
      }
      if (!insuranceProvider && profile.insurance_provider) {
        insuranceProvider = profile.insurance_provider;
      }
      if (!insuranceNumber && profile.insurance_number) {
        insuranceNumber = profile.insurance_number;
      }
      if (profile.updated_at && (!updatedAt || profile.updated_at > updatedAt)) {
        updatedAt = profile.updated_at;
      }
    }

    const records = ((recordsRes.data ?? []) as Array<{
      id: string;
      clinic_id: string;
      record_type: string;
      title: string;
      content: string | null;
      created_at: string;
      clinics: { id: string; name: string } | { id: string; name: string }[] | null;
      doctors: { id: string; name: string } | { id: string; name: string }[] | null;
    }>).map((rec) => {
      const clinicObj = Array.isArray(rec.clinics) ? rec.clinics[0] : rec.clinics;
      const doctorObj = Array.isArray(rec.doctors) ? rec.doctors[0] : rec.doctors;
      return {
        id: rec.id,
        clinic_id: rec.clinic_id,
        clinic_name: clinicObj?.name ?? null,
        doctor_name: doctorObj?.name ?? null,
        record_type: rec.record_type,
        title: rec.title,
        content: rec.content ?? null,
        created_at: rec.created_at,
      };
    });

    const documents = ((attachmentsRes.data ?? []) as Array<{
      id: string;
      clinic_id: string;
      medical_record_id: string | null;
      file_url: string;
      file_type: string;
      file_size: number | null;
      created_at: string;
      clinics: { id: string; name: string } | { id: string; name: string }[] | null;
      medical_records: { id: string; title: string } | { id: string; title: string }[] | null;
    }>).map((att, index) => {
      const clinicObj = Array.isArray(att.clinics) ? att.clinics[0] : att.clinics;
      const recordObj = Array.isArray(att.medical_records) ? att.medical_records[0] : att.medical_records;
      return {
        id: att.id,
        clinic_id: att.clinic_id,
        clinic_name: clinicObj?.name ?? null,
        medical_record_id: att.medical_record_id ?? null,
        medical_record_title: recordObj?.title ?? null,
        file_name: extractDisplayFileName(att.file_url ?? '', att.file_type ?? '', index),
        file_type: att.file_type,
        file_size: att.file_size ?? null,
        created_at: att.created_at,
      };
    });

    return NextResponse.json(
      {
        data: {
          summary: {
            blood_type: bloodType,
            allergies: [...allergiesSet],
            chronic_conditions: [...conditionsSet],
            emergency_contact_name: emergencyContactName,
            emergency_contact_phone: emergencyContactPhone,
            insurance_provider: insuranceProvider,
            insurance_number: insuranceNumber,
            updated_at: updatedAt,
          },
          records,
          documents,
        },
      },
      { headers: { 'Cache-Control': 'no-store, private' } },
    );
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

export async function PUT(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'patient-medical-history-put', 20, 60_000);
    assertSameOrigin(request);
    assertJsonRequest(request);

    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return unauthorized('Not signed in');

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = updatePatientMedicalHistorySchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const serviceClient = getServiceClient();

    const { data: patients, error: patientsError } = await serviceClient
      .from('patients')
      .select('id')
      .eq('auth_uid', user.id)
      .is('deleted_at', null)
      .limit(20);

    if (patientsError) return internalError(patientsError.message);
    if (!patients || patients.length === 0) {
      return unauthorized('No patient account linked');
    }

    const chronicConditions = normalizeMedicalList(parsed.data.chronic_conditions);
    const allergies = normalizeMedicalList(parsed.data.allergies);
    const nowIso = new Date().toISOString();

    const rows = patients.map((p) => ({
      patient_id: String(p.id),
      chronic_conditions: chronicConditions,
      allergies,
      updated_at: nowIso,
    }));

    const { error: upsertError } = await serviceClient
      .from('patient_profiles')
      .upsert(rows, { onConflict: 'patient_id' });

    if (upsertError) return internalError(upsertError.message);

    return NextResponse.json(
      {
        data: {
          chronic_conditions: chronicConditions,
          allergies,
          updated_at: nowIso,
        },
      },
      { headers: { 'Cache-Control': 'no-store, private' } },
    );
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
