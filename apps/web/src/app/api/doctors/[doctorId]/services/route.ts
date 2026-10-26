export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess, parseBody } from '@/lib/api/utils';
import { doctorServiceAssignmentSchema } from '@/lib/validators/doctor';
import { fromZodError, notFound, badRequest } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ doctorId: string }> },
) {
  const { doctorId } = await params;
  const { supabase, clinicId } = await requireClinicAccess();

  const { data: doctor } = await supabase
    .from('doctors')
    .select('id')
    .eq('id', doctorId)
    .eq('clinic_id', clinicId)
    .is('deleted_at', null)
    .single();

  if (!doctor) {
    return notFound('Doctor not found');
  }

  const { data: services, error } = await supabase
    .from('doctor_services')
    .select('*, services(name, name_ar, duration_minutes, price, color, category_id)')
    .eq('doctor_id', doctorId)
    .eq('clinic_id', clinicId);

  if (error) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: error.message }, { status: 500 });
  }

  return NextResponse.json(services ?? []);
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ doctorId: string }> },
) {
  const { doctorId } = await params;
  const { supabase, clinicId } = await requireClinicAccess();

  const { data: doctor } = await supabase
    .from('doctors')
    .select('id')
    .eq('id', doctorId)
    .eq('clinic_id', clinicId)
    .is('deleted_at', null)
    .single();

  if (!doctor) {
    return notFound('Doctor not found');
  }

  const body = await parseBody<Record<string, unknown>>(request);
  const parsed = doctorServiceAssignmentSchema.safeParse(body);

  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  const { data: existingService } = await supabase
    .from('services')
    .select('id, duration_minutes, price, before_buffer_minutes, after_buffer_minutes')
    .eq('id', parsed.data.service_id)
    .eq('clinic_id', clinicId)
    .single();

  if (!existingService) {
    return notFound('Service not found');
  }

  const { data: existingAssignment } = await supabase
    .from('doctor_services')
    .select('id')
    .eq('doctor_id', doctorId)
    .eq('service_id', parsed.data.service_id)
    .single();

  if (existingAssignment) {
    return NextResponse.json({ code: 'CONFLICT', message: 'Service already assigned to this doctor' }, { status: 409 });
  }

  const assignmentData = {
    doctor_id: doctorId,
    clinic_id: clinicId,
    service_id: parsed.data.service_id,
    duration_minutes: parsed.data.duration_minutes ?? existingService.duration_minutes,
    price: parsed.data.price ?? existingService.price,
    before_buffer_minutes: parsed.data.before_buffer_minutes ?? existingService.before_buffer_minutes,
    after_buffer_minutes: parsed.data.after_buffer_minutes ?? existingService.after_buffer_minutes,
  };

  const { data: assignment, error } = await supabase
    .from('doctor_services')
    .insert(assignmentData)
    .select('*, services(name, name_ar, duration_minutes, price, color)')
    .single();

  if (error) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: error.message }, { status: 500 });
  }

  await writeAuditLog({
    clinic_id: clinicId,
    action: 'CREATE',
    entity_type: 'doctor_service',
    entity_id: assignment.id,
    new_values: assignmentData as Record<string, unknown>,
  });

  return NextResponse.json(assignment, { status: 201 });
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ doctorId: string }> },
) {
  const { doctorId } = await params;
  const { supabase, clinicId } = await requireClinicAccess();

  const body = await parseBody<Record<string, unknown>>(request);
  const parsed = doctorServiceAssignmentSchema.safeParse(body);

  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  const { data: existing } = await supabase
    .from('doctor_services')
    .select('*, services(name, name_ar)')
    .eq('doctor_id', doctorId)
    .eq('service_id', parsed.data.service_id)
    .eq('clinic_id', clinicId)
    .single();

  if (!existing) {
    return notFound('Service assignment not found');
  }

  const updateData: Record<string, unknown> = {};
  if (parsed.data.duration_minutes !== undefined) updateData.duration_minutes = parsed.data.duration_minutes;
  if (parsed.data.price !== undefined) updateData.price = parsed.data.price;
  if (parsed.data.before_buffer_minutes !== undefined) updateData.before_buffer_minutes = parsed.data.before_buffer_minutes;
  if (parsed.data.after_buffer_minutes !== undefined) updateData.after_buffer_minutes = parsed.data.after_buffer_minutes;

  if (Object.keys(updateData).length === 0) {
    return badRequest('No fields to update');
  }

  const { data: updated, error } = await supabase
    .from('doctor_services')
    .update(updateData)
    .eq('id', existing.id)
    .select('*, services(name, name_ar, duration_minutes, price, color)')
    .single();

  if (error) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: error.message }, { status: 500 });
  }

  await writeAuditLog({
    clinic_id: clinicId,
    action: 'UPDATE',
    entity_type: 'doctor_service',
    entity_id: existing.id,
    old_values: { service_id: parsed.data.service_id, ...existing },
    new_values: { service_id: parsed.data.service_id, ...updateData },
  });

  return NextResponse.json(updated);
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ doctorId: string }> },
) {
  const { doctorId } = await params;
  const { supabase, clinicId } = await requireClinicAccess();

  const { searchParams } = new URL(request.url);
  const serviceId = searchParams.get('serviceId');

  if (!serviceId) {
    return badRequest('Service ID is required');
  }

  const { data: existing } = await supabase
    .from('doctor_services')
    .select('*')
    .eq('doctor_id', doctorId)
    .eq('service_id', serviceId)
    .eq('clinic_id', clinicId)
    .single();

  if (!existing) {
    return notFound('Service assignment not found');
  }

  const { error } = await supabase
    .from('doctor_services')
    .delete()
    .eq('id', existing.id);

  if (error) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: error.message }, { status: 500 });
  }

  await writeAuditLog({
    clinic_id: clinicId,
    action: 'DELETE',
    entity_type: 'doctor_service',
    entity_id: existing.id,
    old_values: { service_id: serviceId, doctor_id: doctorId },
  });

  return NextResponse.json({ success: true });
}
