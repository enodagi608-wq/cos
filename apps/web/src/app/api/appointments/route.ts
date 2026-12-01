export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { createAppointmentSchema, appointmentQuerySchema } from '@/lib/validators/appointment';
import { fromZodError, badRequest, notFound, conflict } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';
import { enforceQuota, trackUsage, QuotaExceededError } from '@/lib/billing/enforce';
import { getServiceClient } from '@/lib/supabase/service';
import { scheduleAppointmentReminders } from '@/lib/communication/schedule-reminders';

export async function GET(request: NextRequest) {
  try {
    const { supabase, clinicId, role, internalUserId } = await requireClinicAccess();

    const url = new URL(request.url);
    const params = appointmentQuerySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!params.success) return fromZodError(params.error);

    const { doctor_id, patient_id, status, date_from, date_to, page, page_size } = params.data;

    const appointmentSelect = role === 'receptionist'
      ? `*, doctors:doctor_id (id, name, color, specialty_id), services:service_id (id, name, name_ar, duration_minutes)`
      : `*, doctors:doctor_id (id, name, color, specialty_id), patients:patient_id (id, name, phone, gender), services:service_id (id, name, name_ar, duration_minutes)`;

    let query = supabase
      .from('appointments')
      .select(appointmentSelect, { count: 'exact' })
      .eq('clinic_id', clinicId)
      .is('deleted_at', null)
      .order('start_time', { ascending: false })
      .range((page - 1) * page_size, page * page_size - 1);

    if (doctor_id) query = query.eq('doctor_id', doctor_id);
    if (patient_id) query = query.eq('patient_id', patient_id);
    if (status) query = query.eq('status', status);
    if (date_from) query = query.gte('start_time', date_from);
    if (date_to) query = query.lte('start_time', date_to);

    // Doctors can only see their own appointments — enforce server-side even if
    // the client sends a different doctor_id in the query string.
    if (role === 'doctor') {
      const { data: doctorProfile } = await supabase
        .from('doctors')
        .select('id')
        .eq('clinic_id', clinicId)
        .eq('user_id', internalUserId)
        .maybeSingle();
      if (doctorProfile?.id) {
        query = query.eq('doctor_id', doctorProfile.id);
      }
    }

    const { data, count, error } = await query;
    if (error) return badRequest(error.message);

    let rows = (data ?? []) as unknown as Array<Record<string, unknown>>;
    if (role === 'receptionist' && rows.length > 0) {
      const patientIds = [...new Set(rows
        .map((row) => row.patient_id)
        .filter((id): id is string => typeof id === 'string'))];
      const { data: directory, error: directoryError } = await supabase.rpc('list_reception_patient_directory', {
        p_clinic_id: clinicId,
        p_search: null,
        p_status: 'all',
        p_offset: 0,
        p_limit: 100,
        p_patient_ids: patientIds,
      });
      if (directoryError || !directory) return badRequest('Unable to load patient directory entries');
      const directoryRows = (directory.data ?? []) as Array<Record<string, unknown>>;
      const patientsById = new Map(directoryRows.map((patient) => [String(patient.id), patient]));
      rows = rows.map((row) => ({ ...row, patients: patientsById.get(String(row.patient_id)) ?? null }));
    }

    return NextResponse.json({ data: rows, total: count ?? 0, page, page_size });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, clinicId, role } = await requireClinicAccess();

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

    const patient = role === 'receptionist'
      ? await supabase.rpc('list_reception_patient_directory', {
          p_clinic_id: clinicId,
          p_search: null,
          p_status: 'all',
          p_offset: 0,
          p_limit: 1,
          p_patient_ids: [patient_id],
        }).then(({ data, error }) => ({ data: data?.data?.[0] ?? null, error }))
      : await supabase
          .from('patients')
          .select('id, status')
          .eq('id', patient_id)
          .eq('clinic_id', clinicId)
          .single();

    if (patient.error || !patient.data) return notFound('Patient not found');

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

    try {
      await enforceQuota(clinicId, 'appointments_per_month');
    } catch (quotaError) {
      if (quotaError instanceof QuotaExceededError) {
        return NextResponse.json(
          {
            code: 'QUOTA_EXCEEDED',
            message: 'Monthly appointment limit reached for your plan. Upgrade to schedule more appointments.',
          },
          { status: 403 },
        );
      }
      throw quotaError;
    }

    try {
      await enforceQuota(clinicId, 'appointments_per_month');
    } catch (quotaError) {
      if (quotaError instanceof QuotaExceededError) {
        return NextResponse.json(
          {
            code: 'QUOTA_EXCEEDED',
            message: 'Monthly appointment limit reached for your plan. Upgrade to schedule more appointments.',
          },
          { status: 403 },
        );
      }
      throw quotaError;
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
        timezone: 'UTC',
        total_occupied_minutes: Math.round((new Date(end_time).getTime() - new Date(start_time).getTime()) / 60000),
      })
      .select()
      .single();

    if (error) {
      if (
        error.code === '23P01' ||
        error.code === '23505' ||
        error.message?.includes('no_double_booking') ||
        error.message?.includes('exclusion')
      ) {
        return conflict('This time slot is already booked');
      }
      return badRequest(error.message);
    }

    await trackUsage(clinicId, 'appointments');

    try {
      const serviceClient = getServiceClient();
      await scheduleAppointmentReminders(serviceClient, {
        clinicId,
        appointmentId: data.id,
        patientId: data.patient_id,
        startTime: data.start_time,
        status: data.status ?? 'pending',
      });
    } catch {
      // Reminder scheduling is best-effort and must not fail appointment creation.
    }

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
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      (error.code === '23P01' || error.code === '23505')
    ) {
      return conflict('This time slot is already booked');
    }
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
