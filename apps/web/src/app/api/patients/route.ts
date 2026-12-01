export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireClinicAccess, parseBody } from '@/lib/api/utils';
import { assertSameOrigin, sanitizePostgrestTerm } from '@/lib/api/security';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { can, type UserRole } from '@/lib/permissions/roles';
import { patientSchema } from '@/lib/validators/patient';
import { fromZodError, conflict, forbidden } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';
import { enforceQuota, trackUsage, QuotaExceededError } from '@/lib/billing/enforce';

export async function GET(request: NextRequest) {
  rateLimitOrThrow(request, 'patients-list', 60, 60_000);
  const { supabase, clinicId, role } = await requireClinicAccess();

  const { searchParams } = new URL(request.url);
  const q = sanitizePostgrestTerm(searchParams.get('q'));
  const status = searchParams.get('status');
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10));
  const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get('page_size') ?? '20', 10)));

  if (role === 'receptionist') {
    const { data, error } = await supabase.rpc('list_reception_patient_directory', {
      p_clinic_id: clinicId,
      p_search: q && q.length >= 2 ? q : null,
      p_status: status && ['active', 'inactive'].includes(status) ? status : 'all',
      p_offset: (page - 1) * pageSize,
      p_limit: pageSize,
      p_patient_ids: null,
    });
    if (error || !data) {
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to load patient directory' }, { status: 500 });
    }
    return NextResponse.json({ data: data.data ?? [], total: data.total ?? 0, page, page_size: pageSize });
  }

  let query = supabase
    .from('patients')
    .select('*', { count: 'exact' })
    .eq('clinic_id', clinicId)
    .is('deleted_at', null);

  if (q && q.length >= 2) {
    query = query.or(`name.ilike.%${q}%,phone.ilike.%${q}%,email.ilike.%${q}%,national_id.ilike.%${q}%`);
  }

  if (status && ['active', 'inactive'].includes(status)) {
    query = query.eq('status', status);
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const { data, error, count } = await query
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to load patients' }, { status: 500 });
  }

  return NextResponse.json({ data: data ?? [], total: count ?? 0, page, page_size: pageSize });
}

export async function POST(request: NextRequest) {
  assertSameOrigin(request);
  rateLimitOrThrow(request, 'patients-create', 30, 60_000);
  const { supabase, clinicId, role } = await requireClinicAccess();

  if (!can(role as UserRole).manage('patient') && !can(role as UserRole).create('patient')) {
    return forbidden('Your role cannot create patient records');
  }

  const body = await parseBody<Record<string, unknown>>(request);

  if (role === 'receptionist') {
    const limitedSchema = z.object({
      name: z.string().trim().min(1).max(200),
      phone: z.union([z.string().max(50), z.null()]).optional(),
      email: z.union([z.string().email().max(320), z.literal(''), z.null()]).optional(),
    }).strict();
    const limited = limitedSchema.safeParse(body);
    if (!limited.success) return fromZodError(limited.error);

    try {
      await enforceQuota(clinicId, 'patients');
    } catch (quotaError) {
      if (quotaError instanceof QuotaExceededError) {
        return NextResponse.json(
          { code: 'QUOTA_EXCEEDED', message: 'Patient limit reached for your plan. Upgrade to add more patients.' },
          { status: 403 },
        );
      }
      throw quotaError;
    }

    const { data: patient, error } = await supabase.rpc('create_reception_patient', {
      p_clinic_id: clinicId,
      p_name: limited.data.name,
      p_phone: limited.data.phone ?? null,
      p_email: limited.data.email ?? null,
    });
    if (error?.code === '23505') return conflict('A patient with this contact information already exists');
    if (error || !patient) {
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to create patient' }, { status: 500 });
    }

    await trackUsage(clinicId, 'patients');
    await writeAuditLog({
      clinic_id: clinicId,
      action: 'CREATE',
      entity_type: 'patient',
      entity_id: patient.id,
      new_values: { fields: ['name', 'phone', 'email'], redacted: true },
    });
    return NextResponse.json(patient, { status: 201 });
  }

  const parsed = patientSchema.safeParse(body);

  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  const { phone, email, national_id } = parsed.data;

  const duplicateFields: { column: string; value: string }[] = [];
  if (phone) duplicateFields.push({ column: 'phone', value: phone });
  if (email) duplicateFields.push({ column: 'email', value: email });
  if (national_id) duplicateFields.push({ column: 'national_id', value: national_id });

  for (const { column, value } of duplicateFields) {
    const { data: existing } = await supabase
      .from('patients')
      .select('id')
      .eq('clinic_id', clinicId)
      .eq(column, value)
      .is('deleted_at', null)
      .maybeSingle();

    if (existing) {
      return conflict(`A patient with this ${column.replace('_', ' ')} already exists`);
    }
  }

  try {
    await enforceQuota(clinicId, 'patients');
  } catch (quotaError) {
    if (quotaError instanceof QuotaExceededError) {
      return NextResponse.json(
        { code: 'QUOTA_EXCEEDED', message: 'Patient limit reached for your plan. Upgrade to add more patients.' },
        { status: 403 },
      );
    }
    throw quotaError;
  }

  const { data: patient, error } = await supabase
    .from('patients')
    .insert({ ...parsed.data, clinic_id: clinicId })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to create patient' }, { status: 500 });
  }

  await trackUsage(clinicId, 'patients');

  await writeAuditLog({
    clinic_id: clinicId,
    action: 'CREATE',
    entity_type: 'patient',
    entity_id: patient.id,
    new_values: parsed.data as Record<string, unknown>,
  });

  return NextResponse.json(patient, { status: 201 });
}
