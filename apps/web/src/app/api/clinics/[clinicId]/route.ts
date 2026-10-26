export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess, parseBody } from '@/lib/api/utils';
import { clinicSettingsSchema } from '@/lib/validators/clinic';
import { fromZodError, forbidden } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ clinicId: string }> },
) {
  const { clinicId } = await params;
  const { supabase } = await requireClinicAccess(clinicId);

  const { data: clinic, error } = await supabase
    .from('clinics')
    .select('*')
    .eq('id', clinicId)
    .single();

  if (error || !clinic) {
    return NextResponse.json({ code: 'NOT_FOUND', message: 'Clinic not found' }, { status: 404 });
  }

  return NextResponse.json(clinic);
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ clinicId: string }> },
) {
  const { clinicId } = await params;
  const { supabase, role } = await requireClinicAccess(clinicId);

  if (role !== 'owner' && role !== 'manager') {
    return forbidden('Only owner or manager can update clinic settings');
  }

  const body = await parseBody<Record<string, unknown>>(request);
  const parsed = clinicSettingsSchema.safeParse(body);

  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  const { data: oldClinic } = await supabase
    .from('clinics')
    .select('*')
    .eq('id', clinicId)
    .single();

  const { data: updatedClinic, error } = await supabase
    .from('clinics')
    .update(parsed.data)
    .eq('id', clinicId)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: error.message }, { status: 500 });
  }

  await writeAuditLog({
    clinic_id: clinicId,
    action: 'UPDATE',
    entity_type: 'clinic',
    entity_id: clinicId,
    old_values: oldClinic ?? undefined,
    new_values: parsed.data as Record<string, unknown>,
  });

  return NextResponse.json(updatedClinic);
}
