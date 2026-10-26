import type { SupabaseClient } from '@supabase/supabase-js';
import { createHash, randomUUID } from 'crypto';
import { generateSlots } from '@/lib/scheduling/slots';
import type { PublicBookingInput, PublicPatientInfo } from '@/lib/validators/public-booking';

export interface PublicClinic {
  id: string;
  slug: string;
  name: string;
  timezone: string;
}

const CONFLICT_CODE = '23505';

/**
 * Resolves a published clinic by slug. Returns null if not found/not published.
 */
export async function resolvePublicClinic(supabase: SupabaseClient, slug: string): Promise<PublicClinic | null> {
  const { data } = await supabase
    .from('clinics')
    .select('id, slug, name, timezone, slot_interval_minutes')
    .eq('slug', slug)
    .eq('is_published', true)
    .is('deleted_at', null)
    .maybeSingle();

  if (!data) return null;
  return { id: data.id, slug: data.slug, name: data.name, timezone: data.timezone };
}

export interface ServiceDuration {
  duration_minutes: number;
  before_buffer: number;
  after_buffer: number;
  preparation_minutes: number;
  cleaning_minutes: number;
}

/**
 * Verifies a requested slot is genuinely available at booking time.
 * Re-runs the scheduling engine — a slot that was shown earlier but got
 * booked by someone else (or falls in a break/holiday) is rejected.
 */
export async function verifySlotAvailability(
  supabase: SupabaseClient,
  input: { clinicId: string; doctorId: string; serviceId: string; date: string; startTime: string },
  service: ServiceDuration,
): Promise<boolean> {
  const slots = await generateSlots(
    {
      doctorId: input.doctorId,
      date: input.date,
      clinicId: input.clinicId,
      serviceDuration: service.duration_minutes,
      serviceBeforeBuffer: service.before_buffer,
      serviceAfterBuffer: service.after_buffer,
    },
    supabase,
  );

  const requestedStart = new Date(input.startTime).toISOString();
  return slots.some(s => s.available && new Date(s.start_time).toISOString() === requestedStart);
}

export interface BookingServiceInfo extends ServiceDuration {
  id: string;
  name: string;
  price: number | null;
}

/**
 * Loads the service and its doctor-service link with the clinic context.
 * Returns null if any of clinic/service/doctor/link is invalid or not public.
 */
export async function resolveBookingEntities(
  supabase: SupabaseClient,
  input: { clinicId: string; doctorId: string; serviceId: string },
): Promise<{ doctor: { id: string; name: string }; service: BookingServiceInfo } | null> {
  const [{ data: doctor }, { data: service }, { data: link }] = await Promise.all([
    supabase
      .from('doctors')
      .select('id, name')
      .eq('id', input.doctorId)
      .eq('clinic_id', input.clinicId)
      .eq('is_public', true)
      .eq('status', 'active')
      .is('deleted_at', null)
      .maybeSingle(),
    supabase
      .from('services')
      .select('id, name, price, duration_minutes, before_buffer, after_buffer, preparation_minutes, cleaning_minutes')
      .eq('id', input.serviceId)
      .eq('clinic_id', input.clinicId)
      .eq('is_public', true)
      .eq('active', true)
      .is('deleted_at', null)
      .maybeSingle(),
    supabase
      .from('doctor_services')
      .select('doctor_id, service_id, price_override, before_buffer_override, after_buffer_override')
      .eq('doctor_id', input.doctorId)
      .eq('service_id', input.serviceId)
      .maybeSingle(),
  ]);

  if (!doctor || !service) return null;

  return {
    doctor: { id: doctor.id, name: doctor.name },
    service: {
      id: service.id,
      name: service.name,
      price: link?.price_override ?? service.price,
      duration_minutes: service.duration_minutes,
      before_buffer: link?.before_buffer_override ?? service.before_buffer ?? 0,
      after_buffer: link?.after_buffer_override ?? service.after_buffer ?? 0,
      preparation_minutes: service.preparation_minutes ?? 0,
      cleaning_minutes: service.cleaning_minutes ?? 0,
    },
  };
}

/**
 * Finds an existing patient in the clinic by phone or email, or creates one.
 */
export async function findOrCreatePatient(
  supabase: SupabaseClient,
  clinicId: string,
  info: PublicPatientInfo,
): Promise<{ id: string; created: boolean }> {
  const phone = info.phone.trim();
  const email = (info.email ?? '').trim().toLowerCase() || null;

  const { data: patient } = await supabase
    .from('patients')
    .select('id, name, phone, email')
    .eq('clinic_id', clinicId)
    .or(`phone.eq.${phone}${email ? `,email.eq.${email}` : ''}`)
    .is('deleted_at', null)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (patient) {
    const nextName = `${info.first_name} ${info.last_name}`.trim();
    const shouldUpdate = patient.name !== nextName || patient.phone !== phone || patient.email !== email;

    if (shouldUpdate || !patient.phone || !patient.email) {
      await supabase
        .from('patients')
        .update({
          first_name: info.first_name,
          last_name: info.last_name,
          name: nextName,
          phone,
          email,
          consent_for_treatment: info.consent_for_treatment,
          consent_for_data_processing: info.consent_for_data_processing,
          consent_for_contact: info.consent_for_treatment,
        })
        .eq('id', patient.id);
    }

    return { id: patient.id, created: false };
  }

  const { data: created, error } = await supabase
    .from('patients')
    .insert({
      clinic_id: clinicId,
      first_name: info.first_name,
      last_name: info.last_name,
      name: `${info.first_name} ${info.last_name}`.trim(),
      phone,
      email,
      consent_for_treatment: info.consent_for_treatment,
      consent_for_data_processing: info.consent_for_data_processing,
      consent_for_contact: info.consent_for_treatment,
      privacy_opt_out_marketing: false,
      status: 'active',
    })
    .select('id')
    .single();

  if (error) throw error;
  return { id: created.id, created: true };
}

export interface PublicBookingResult {
  appointment: {
    id: string;
    appointment_number: string;
    status: string;
    start_time: string;
    end_time: string;
    confirmation_token: string;
  };
  patient: { id: string };
}

/**
 * Creates a public booking with full validation:
 * - published clinic + public doctor/service + doctor-service link
 * - idempotency (duplicate submission protection)
 * - slot re-verification through the scheduling engine
 * - appointment number via DB sequence, status history, confirmation token
 *
 * Throws typed errors for API layers to translate.
 */
export async function createPublicBooking(
  supabase: SupabaseClient,
  input: PublicBookingInput,
  ipHash: string,
): Promise<PublicBookingResult> {
  const clinic = await resolvePublicClinic(supabase, input.clinic_slug);
  if (!clinic) throw new Error('CLINIC_NOT_FOUND');

  const entities = await resolveBookingEntities(supabase, {
    clinicId: clinic.id,
    doctorId: input.doctor_id,
    serviceId: input.service_id,
  });
  if (!entities) throw new Error('ENTITY_NOT_AVAILABLE');

  const start = new Date(input.start_time);
  const end = new Date(start.getTime() + entities.service.duration_minutes * 60 * 1000);

  const { id: patientId } = await findOrCreatePatient(supabase, clinic.id, input.patient);

  const { data: numberResult, error: numberError } = await supabase.rpc('generate_appointment_number', {
    p_clinic_id: clinic.id,
  });
  if (numberError || !numberResult) throw new Error('NUMBER_GENERATION_FAILED');

  const totalOccupied =
    entities.service.duration_minutes +
    entities.service.preparation_minutes +
    entities.service.cleaning_minutes +
    entities.service.before_buffer +
    entities.service.after_buffer;

  const appointmentId = randomUUID();

  const { error: idempotencyError } = await supabase
    .from('booking_idempotency')
    .insert({ id: appointmentId, clinic_id: clinic.id, idempotency_key: input.idempotency_key, ip_hash: ipHash, appointment_id: appointmentId })
    .select('appointment_id')
    .single();

  if (idempotencyError && idempotencyError.code === '23505') {
    const { data: existingKey } = await supabase
      .from('booking_idempotency')
      .select('appointment_id')
      .eq('clinic_id', clinic.id)
      .eq('idempotency_key', input.idempotency_key)
      .maybeSingle();
    if (existingKey?.appointment_id) {
      const { data: existingAppointment } = await supabase
        .from('appointments')
        .select('id, appointment_number, status, start_time, end_time, confirmation_token, patient_id')
        .eq('id', existingKey.appointment_id)
        .maybeSingle();
      if (existingAppointment) {
        return {
          appointment: {
            id: existingAppointment.id,
            appointment_number: existingAppointment.appointment_number,
            status: existingAppointment.status,
            start_time: existingAppointment.start_time,
            end_time: existingAppointment.end_time,
            confirmation_token: existingAppointment.confirmation_token,
          },
          patient: { id: existingAppointment.patient_id ?? '' },
        };
      }
    }
    throw new Error('SLOT_UNAVAILABLE');
  }
  if (idempotencyError) throw idempotencyError;

  const slotAvailable = await verifySlotAvailability(supabase, {
    clinicId: clinic.id,
    doctorId: input.doctor_id,
    serviceId: input.service_id,
    date: input.date,
    startTime: input.start_time,
  }, entities.service);

  if (!slotAvailable) throw new Error('SLOT_UNAVAILABLE');

  const { data: appointment, error } = await supabase
    .from('appointments')
    .insert({
      id: appointmentId,
      clinic_id: clinic.id,
      doctor_id: input.doctor_id,
      patient_id: patientId,
      service_id: input.service_id,
      status: 'pending',
      appointment_number: String(numberResult),
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      buffer_start: new Date(start.getTime() - entities.service.before_buffer * 60 * 1000).toISOString(),
      buffer_end: new Date(end.getTime() + entities.service.after_buffer * 60 * 1000).toISOString(),
      total_occupied_minutes: totalOccupied,
      timezone: clinic.timezone,
      notes: input.patient.notes || null,
      source: 'online_booking',
      confirmation_token: randomUUID(),
    })
    .select('id, appointment_number, status, start_time, end_time, confirmation_token, patient_id')
    .single();

  if (error) {
    if (error.code === CONFLICT_CODE) throw new Error('SLOT_UNAVAILABLE');
    if (error.code === '23505') {
      await supabase.from('booking_idempotency').delete().eq('id', appointmentId);
      throw new Error('SLOT_UNAVAILABLE');
    }
    throw error;
  }

  return {
    appointment: {
      id: appointment.id,
      appointment_number: appointment.appointment_number,
      status: appointment.status,
      start_time: appointment.start_time,
      end_time: appointment.end_time,
      confirmation_token: appointment.confirmation_token,
    },
    patient: { id: appointment.patient_id },
  };
}

export function hashIp(ip: string): string {
  return createHash('sha256').update(`cos-booking:${ip}`).digest('hex').slice(0, 32);
}
