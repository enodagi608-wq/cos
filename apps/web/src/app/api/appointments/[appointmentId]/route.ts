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
    const { supabase, clinicId } = await requireClinicAccess();
    const { appointmentId } = await params;

    const { data, error } = await supabase
      .from('appointments')
      .select(`
        *,
        doctors:doctor_id (id, name, email, phone, color, specialty_id, license_number),
        patients:patient_id (id, name, phone, email, gender, birth_date),
        services:service_id (id, name, name_ar, duration_minutes, price, color)
      `)
      .eq('id', appointmentId)
      .eq('clinic_id', clinicId)
      .is('deleted_at', null)
      .single();

    if (error || !data) return notFound('Appointment not found');

    const { data: history } = await supabase
      .from('appointment_status_history')
      .select('*')
      .eq('appointment_id', appointmentId)
      .order('created_at', { ascending: true });

    return NextResponse.json({ ...data, status_history: history ?? [] });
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
    const { supabase, clinicId, user } = await requireClinicAccess();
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
      await supabase.from('appointment_status_history').insert({
        appointment_id: appointmentId,
        from_status: existing.status,
        to_status: parsed.data.status,
        changed_by: user.id,
        reason: parsed.data.cancellation_reason || null,
      });

      if (parsed.data.status === 'cancelled') {
        updateData.cancelled_by = user.id;
        updateData.cancelled_at = new Date().toISOString();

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
