export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { updateAppointmentSchema, isValidTransition } from '@/lib/validators/appointment';
import { fromZodError, badRequest, notFound } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';
import { getServiceClient } from '@/lib/supabase/service';
import { notifyWaitlistForCancellation } from '@/lib/public/waitlist';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ appointmentId: string }> },
) {
  try {
    const { supabase, clinicId, role } = await requireClinicAccess();
    const { appointmentId } = await params;

    const appointmentSelect = role === 'receptionist'
      ? `*, doctors:doctor_id (id, name, email, phone, color, specialty_id, license_number), services:service_id (id, name, name_ar, duration_minutes, price, color)`
      : `*, doctors:doctor_id (id, name, email, phone, color, specialty_id, license_number), patients:patient_id (id, name, phone, email, gender, birth_date), services:service_id (id, name, name_ar, duration_minutes, price, color)`;

    const { data, error } = await supabase
      .from('appointments')
      .select(appointmentSelect)
      .eq('id', appointmentId)
      .eq('clinic_id', clinicId)
      .is('deleted_at', null)
      .single();

    if (error || !data) return notFound('Appointment not found');
    let appointment = data as unknown as Record<string, unknown>;

    if (role === 'receptionist') {
      const { data: directory, error: directoryError } = await supabase.rpc('list_reception_patient_directory', {
        p_clinic_id: clinicId,
        p_search: null,
        p_status: 'all',
        p_offset: 0,
        p_limit: 1,
        p_patient_ids: [String(appointment.patient_id)],
      });
      if (directoryError) return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Unable to load patient directory entry' }, { status: 500 });
      appointment = { ...appointment, patients: directory?.data?.[0] ?? null };
    }

    const { data: history } = await supabase
      .from('appointment_status_history')
      .select('*')
      .eq('appointment_id', appointmentId)
      .order('created_at', { ascending: true });

    return NextResponse.json({ ...appointment, status_history: history ?? [] });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ appointmentId: string }> },
) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();
    const { appointmentId } = await params;

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = updateAppointmentSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const { data: existing } = await supabase
      .from('appointments')
      .select('*')
      .eq('id', appointmentId)
      .eq('clinic_id', clinicId)
      .is('deleted_at', null)
      .single();

    if (!existing) return notFound('Appointment not found');

    if (parsed.data.status && parsed.data.status !== existing.status) {
      if (!isValidTransition(existing.status, parsed.data.status)) {
        return badRequest(`Cannot transition from '${existing.status}' to '${parsed.data.status}'`);
      }

      if (parsed.data.status === 'cancelled' && !parsed.data.cancellation_reason) {
        return badRequest('Cancellation reason is required');
      }
    }

    const updateData: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(parsed.data)) {
      if (value !== undefined) {
        updateData[key] = value;
      }
    }

    if (Object.keys(updateData).length === 0) return badRequest('No fields to update');

    updateData.updated_at = new Date().toISOString();

    const { data: updated, error } = await supabase
      .from('appointments')
      .update(updateData)
      .eq('id', appointmentId)
      .eq('clinic_id', clinicId)
      .select()
      .single();

    if (error) return badRequest(error.message);

    if (parsed.data.status && parsed.data.status !== existing.status) {
      if (parsed.data.status === 'cancelled') {
        // Notify waitlisted patients when a slot opens up.
        try {
          const serviceClient = getServiceClient();
          await notifyWaitlistForCancellation(serviceClient, {
            id: appointmentId,
            clinic_id: clinicId,
            doctor_id: existing.doctor_id,
            patient_id: existing.patient_id,
            service_id: existing.service_id,
            start_time: existing.start_time,
          });
        } catch {
          // Waitlist notifications must never break the cancellation flow.
        }
      }
    }

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'UPDATE',
      entity_type: 'appointment',
      entity_id: appointmentId,
      old_values: existing,
      new_values: updateData,
    });

    return NextResponse.json(updated);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ appointmentId: string }> },
) {
  try {
    const { supabase, clinicId, user } = await requireClinicAccess();
    const { appointmentId } = await params;

    const { data: existing } = await supabase
      .from('appointments')
      .select('id, status')
      .eq('id', appointmentId)
      .eq('clinic_id', clinicId)
      .is('deleted_at', null)
      .single();

    if (!existing) return notFound('Appointment not found');

    const { error } = await supabase
      .from('appointments')
      .update({
        deleted_at: new Date().toISOString(),
        deleted_by: user.id,
        deletion_reason: 'Manual deletion',
      })
      .eq('id', appointmentId);

    if (error) return badRequest(error.message);

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'DELETE',
      entity_type: 'appointment',
      entity_id: appointmentId,
      old_values: { id: appointmentId, status: existing.status },
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
