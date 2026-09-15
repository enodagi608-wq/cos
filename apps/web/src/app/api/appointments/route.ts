import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { createAppointmentSchema, appointmentQuerySchema } from '@/lib/validators/appointment';
import { fromZodError, badRequest, notFound, conflict } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';
import { trackUsage } from '@/lib/billing/enforce';

export async function GET(request: NextRequest) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();

    const url = new URL(request.url);
    const params = appointmentQuerySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!params.success) return fromZodError(params.error);

    const { doctor_id, patient_id, status, date_from, date_to, page, page_size } = params.data;

    let query = supabase
      .from('appointments')
      .select(`
        *,
        doctors:doctor_id (id, name, color, specialty_id),
        patients:patient_id (id, name, phone, gender),
        services:service_id (id, name, name_ar, duration_minutes)
      `, { count: 'exact' })
      .eq('clinic_id', clinicId)
      .is('deleted_at', null)
      .order('start_time', { ascending: false })
      .range((page - 1) * page_size, page * page_size - 1);

    if (doctor_id) query = query.eq('doctor_id', doctor_id);
    if (patient_id) query = query.eq('patient_id', patient_id);
    if (status) query = query.eq('status', status);
    if (date_from) query = query.gte('start_time', date_from);
    if (date_to) query = query.lte('start_time', date_to);

    const { data, count, error } = await query;
    if (error) return badRequest(error.message);

    return NextResponse.json({ data: data ?? [], total: count ?? 0, page, page_size });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, clinicId, user } = await requireClinicAccess();

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = createAppointmentSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const { doctor_id, patient_id, service_id, start_time, end_time, notes, source } = parsed.data;

    const { data: service } = await supabase
      .from('services')
      .select('duration_minutes, name')
      .eq('id', service_id)
      .eq('clinic_id', clinicId)
      .single();

    if (!service) return notFound('Service not found');

    const { data: doctor } = await supabase
      .from('doctors')
      .select('id, status')
      .eq('id', doctor_id)
      .eq('clinic_id', clinicId)
      .single();

    if (!doctor || doctor.status !== 'active') return badRequest('Doctor is not available');

    const { data: patient } = await supabase
      .from('patients')
      .select('id, status')
      .eq('id', patient_id)
      .eq('clinic_id', clinicId)
      .single();

    if (!patient) return notFound('Patient not found');

    const { data: existingAppt } = await supabase
      .from('appointments')
      .select('id')
      .eq('doctor_id', doctor_id)
      .gte('start_time', start_time)
      .lt('start_time', end_time)
      .is('deleted_at', null)
      .in('status', ['pending', 'confirmed', 'checked_in', 'waiting', 'in_progress'])
      .limit(1);

    if (existingAppt && existingAppt.length > 0) {
      return conflict('This time slot is already booked');
    }

    const { data: seqResult } = await supabase.rpc('generate_appointment_number', {
      p_clinic_id: clinicId,
    });

    const appointmentNumber = seqResult ?? `APT-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 999999)).padStart(6, '0')}`;

    const { data, error } = await supabase
      .from('appointments')
      .insert({
        clinic_id: clinicId,
        doctor_id,
        patient_id,
        service_id,
        appointment_number: appointmentNumber,
        start_time,
        end_time,
        status: 'pending',
        notes: notes || null,
        source: source || 'reception',
        created_by: user.id,
        timezone: 'UTC',
        total_occupied_minutes: Math.round((new Date(end_time).getTime() - new Date(start_time).getTime()) / 60000),
      })
      .select()
      .single();

    if (error) return badRequest(error.message);

    await supabase.from('appointment_status_history').insert({
      appointment_id: data.id,
      to_status: 'pending',
      changed_by: user.id,
    });

    await trackUsage(clinicId, 'appointments');

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'CREATE',
      entity_type: 'appointment',
      entity_id: data.id,
      new_values: parsed.data,
    });

    return NextResponse.json(data, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
