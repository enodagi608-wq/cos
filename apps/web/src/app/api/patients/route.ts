import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess, parseBody } from '@/lib/api/utils';
import { patientSchema } from '@/lib/validators/patient';
import { fromZodError, conflict } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';
import { enforceQuota, trackUsage, QuotaExceededError } from '@/lib/billing/enforce';

export async function GET(request: NextRequest) {
  const { supabase, clinicId } = await requireClinicAccess();

  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q');
  const status = searchParams.get('status');
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10));
  const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get('page_size') ?? '20', 10)));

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
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: error.message }, { status: 500 });
  }

  return NextResponse.json({ data: data ?? [], total: count ?? 0, page, page_size: pageSize });
}

export async function POST(request: NextRequest) {
  const { supabase, clinicId } = await requireClinicAccess();

  const body = await parseBody<Record<string, unknown>>(request);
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
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: error.message }, { status: 500 });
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
