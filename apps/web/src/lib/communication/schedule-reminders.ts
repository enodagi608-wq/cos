import type { SupabaseClient } from '@supabase/supabase-js';
import type { Channel } from '@cos/communication';
import {
  buildReminderJob,
  computeReminderSchedule,
  dedupeReminders,
  normalizeLeadTimes,
} from './reminders';
import { hasEnvWhatsAppCredentials } from './status-notifications';

export const DEFAULT_REMINDER_LEAD_TIMES = [1440, 120];
export const DEFAULT_REMINDER_CHANNELS: Channel[] = ['email', 'whatsapp'];

export interface ScheduleRemindersInput {
  clinicId: string;
  appointmentId: string;
  patientId: string;
  startTime: string;
  status: string;
}

export interface ScheduleRemindersOutcome {
  scheduled: number;
  skippedReason?: string;
}

/**
 * Automatically schedules reminder jobs (`jobs` table) for pending/confirmed appointments.
 * Includes `'whatsapp'` automatically when clinic WhatsApp Business or global META_WHATSAPP_* is configured,
 * unless explicitly disabled by clinic settings.
 */
export async function scheduleAppointmentReminders(
  supabase: SupabaseClient,
  input: ScheduleRemindersInput,
): Promise<ScheduleRemindersOutcome> {
  if (input.status !== 'pending' && input.status !== 'confirmed') {
    return { scheduled: 0, skippedReason: 'inactive_status' };
  }

  const [settingsRes, waRes] = await Promise.all([
    supabase
      .from('clinic_communication_settings')
      .select('reminder_enabled, reminder_lead_times, reminder_channels')
      .eq('clinic_id', input.clinicId)
      .maybeSingle(),
    supabase
      .from('whatsapp_config')
      .select('is_active, auto_notify_whatsapp')
      .eq('clinic_id', input.clinicId)
      .maybeSingle(),
  ]);

  const settings = settingsRes.data as {
    reminder_enabled?: boolean | null;
    reminder_lead_times?: number[] | null;
    reminder_channels?: string[] | null;
  } | null;

  if (settings?.reminder_enabled === false) {
    return { scheduled: 0, skippedReason: 'reminders_disabled' };
  }

  const waConfig = waRes.data as {
    is_active?: boolean | null;
    auto_notify_whatsapp?: boolean | null;
  } | null;

  const waExplicitlyDisabled = waConfig?.is_active === false || waConfig?.auto_notify_whatsapp === false;
  const waAvailable = !waExplicitlyDisabled && (waConfig?.is_active === true || hasEnvWhatsAppCredentials());

  const leadTimes = normalizeLeadTimes(settings?.reminder_lead_times ?? DEFAULT_REMINDER_LEAD_TIMES);
  const schedule = computeReminderSchedule(input.startTime, leadTimes);
  if (schedule.length === 0) {
    return { scheduled: 0, skippedReason: 'appointment_too_soon' };
  }

  const configuredChannels = (settings?.reminder_channels ?? DEFAULT_REMINDER_CHANNELS).filter(
    (c): c is Channel => c === 'email' || c === 'sms' || c === 'whatsapp',
  );

  // If clinic WhatsApp is available and clinic uses default channel set (no explicit exclusion row), ensure WhatsApp is included.
  const effectiveSet = new Set<Channel>(configuredChannels);
  if (waAvailable && !settings) {
    effectiveSet.add('whatsapp');
  }
  if (waExplicitlyDisabled) {
    effectiveSet.delete('whatsapp');
  }

  const channels = [...effectiveSet];
  if (channels.length === 0) {
    return { scheduled: 0, skippedReason: 'no_channels' };
  }

  const { data: existingJobs } = await supabase
    .from('jobs')
    .select('payload')
    .eq('clinic_id', input.clinicId)
    .eq('type', 'appointment_reminder')
    .eq('status', 'pending')
    .contains('payload', { appointment_id: input.appointmentId });

  const candidates = schedule.flatMap((slot) =>
    channels.map((channel) =>
      buildReminderJob({
        appointmentId: input.appointmentId,
        clinicId: input.clinicId,
        patientId: input.patientId,
        channel,
        leadMinutes: slot.leadMinutes,
        sendAt: slot.sendAt,
        appointmentStart: input.startTime,
      }),
    ),
  );

  const fresh = dedupeReminders(
    (existingJobs ?? []) as Array<{ payload: { appointment_id?: string; channel?: string; lead_minutes?: number } }>,
    candidates,
  );
  if (fresh.length === 0) {
    return { scheduled: 0, skippedReason: 'already_scheduled' };
  }

  const rows = fresh.map((job) => ({
    clinic_id: input.clinicId,
    type: job.type,
    status: job.status,
    payload: job.payload,
    scheduled_at: job.payload.scheduled_at,
  }));

  const { data: inserted, error } = await supabase.from('jobs').insert(rows).select('id');
  if (error) {
    return { scheduled: 0, skippedReason: error.message };
  }

  return { scheduled: inserted?.length ?? rows.length };
}

/**
 * Cancels any pending appointment reminder jobs when an appointment is cancelled,
 * completed, or rescheduled to a new start time.
 */
export async function cancelPendingAppointmentReminders(
  supabase: SupabaseClient,
  clinicId: string,
  appointmentId: string,
  reason = 'Appointment updated',
): Promise<void> {
  await supabase
    .from('jobs')
    .update({
      status: 'cancelled',
      error_message: reason,
    })
    .eq('clinic_id', clinicId)
    .eq('type', 'appointment_reminder')
    .eq('status', 'pending')
    .contains('payload', { appointment_id: appointmentId });
}
