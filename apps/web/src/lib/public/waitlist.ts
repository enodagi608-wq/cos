import type { SupabaseClient } from '@supabase/supabase-js';
import { resolvePublicClinic, resolveBookingEntities, findOrCreatePatient, hashIp } from './booking';
import type { PublicWaitlistInput } from '@/lib/validators/public-booking';
import { dispatchAndRecord } from '@/lib/communication/engine';
import { renderTemplate } from '@cos/communication';

export interface WaitlistResult {
  id: string;
  status: string;
  created: boolean;
}

/**
 * Joins the waitlist for a doctor/service/date.
 * Idempotent: a second submission with the same patient + doctor + service + date
 * returns the existing waiting entry.
 */
export async function joinPublicWaitlist(
  supabase: SupabaseClient,
  input: PublicWaitlistInput,
): Promise<WaitlistResult> {
  const clinic = await resolvePublicClinic(supabase, input.clinic_slug);
  if (!clinic) throw new Error('CLINIC_NOT_FOUND');

  const entities = await resolveBookingEntities(supabase, {
    clinicId: clinic.id,
    doctorId: input.doctor_id,
    serviceId: input.service_id,
  });
  if (!entities) throw new Error('ENTITY_NOT_AVAILABLE');

  const { id: patientId } = await findOrCreatePatient(supabase, clinic.id, input.patient);

  const { data: existing } = await supabase
    .from('waitlist')
    .select('id, status')
    .eq('clinic_id', clinic.id)
    .eq('doctor_id', input.doctor_id)
    .eq('service_id', input.service_id)
    .eq('patient_id', patientId)
    .eq('requested_date', input.requested_date)
    .eq('status', 'waiting')
    .maybeSingle();

  if (existing) return { id: existing.id, status: existing.status, created: false };

  const { data, error } = await supabase
    .from('waitlist')
    .insert({
      clinic_id: clinic.id,
      doctor_id: input.doctor_id,
      patient_id: patientId,
      service_id: input.service_id,
      requested_date: input.requested_date,
      priority: 'normal',
      status: 'waiting',
    })
    .select('id, status')
    .single();

  if (error) throw error;
  return { id: data.id, status: data.status, created: true };
}

export interface CancelledAppointment {
  id: string;
  clinic_id: string;
  doctor_id: string;
  patient_id: string;
  service_id: string;
  start_time: string;
}

/**
 * Called after an appointment is cancelled (staff or patient).
 * Marks matching waitlist entries as 'notified' and dispatches
 * waitlist_available notifications through the standard pipeline.
 */
export async function notifyWaitlistForCancellation(
  supabase: SupabaseClient,
  appointment: CancelledAppointment,
): Promise<number> {
  const date = appointment.start_time.slice(0, 10);

  const { data: entries } = await supabase
    .from('waitlist')
    .select('id, patient_id')
    .eq('clinic_id', appointment.clinic_id)
    .eq('doctor_id', appointment.doctor_id)
    .eq('service_id', appointment.service_id)
    .lte('requested_date', date)
    .eq('status', 'waiting')
    .limit(20);

  if (!entries || entries.length === 0) return 0;

  const patientIds = entries.map(e => e.patient_id);
  const [{ data: patients }, { data: template }, { data: settings }] = await Promise.all([
    supabase.from('patients').select('id, name, phone, email, communication_preferences').in('id', patientIds),
    supabase
      .from('notification_templates')
      .select('id, subject, body, variables, channel')
      .eq('code', 'waitlist_available')
      .is('clinic_id', null)
      .eq('is_active', true)
      .eq('channel', 'email')
      .maybeSingle(),
    supabase
      .from('clinic_communication_settings')
      .select('reminder_channels')
      .eq('clinic_id', appointment.clinic_id)
      .maybeSingle(),
  ]);

  if (!template) return 0;

  let notified = 0;
  for (const entry of entries) {
    const patient = patients?.find(p => p.id === entry.patient_id);
    if (!patient) continue;

    const prefs = (patient.communication_preferences ?? {}) as { email?: boolean; sms?: boolean; whatsapp?: boolean };
    const channels = settings?.reminder_channels ?? ['email', 'whatsapp'];

    const target = channels.find((c: string) => {
      if (c === 'email') return Boolean(patient.email) && prefs.email !== false;
      if (c === 'whatsapp') return Boolean(patient.phone) && prefs.whatsapp !== false;
      if (c === 'sms') return Boolean(patient.phone) && prefs.sms !== false;
      return false;
    });

    const { data: patientRecord } = await supabase
      .from('patients')
      .select('name')
      .eq('id', entry.patient_id)
      .single();

    const vars: Record<string, string> = {
      patient_name: patientRecord?.name ?? '',
      appointment_date: date,
    };
    const title = renderTemplate(template.subject ?? 'Slot available', vars);
    const body = renderTemplate(template.body, vars);

    const { data: notification, error: notifError } = await supabase
      .from('notifications')
      .insert({
        clinic_id: appointment.clinic_id,
        appointment_id: appointment.id,
        channel: target ?? 'email',
        template_id: template.id,
        title,
        body,
        status: 'pending',
      })
      .select('id, channel')
      .single();

    if (notifError || !notification) continue;

    const to = notification.channel === 'email' ? patient.email ?? '' : patient.phone ?? '';
    if (to) {
      await dispatchAndRecord(
        { supabase, clinicId: appointment.clinic_id, notificationId: notification.id, channel: notification.channel },
        to,
        title,
        body,
      ).catch(() => undefined);
    }

    await supabase.from('waitlist').update({ status: 'notified' }).eq('id', entry.id);
    notified += 1;
  }

  return notified;
}

export { hashIp };
