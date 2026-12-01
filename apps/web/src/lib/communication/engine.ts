import type { SupabaseClient } from '@supabase/supabase-js';
import {
  sendViaChannel,
  type Channel,
  type DispatchResult,
  type ProviderConfig,
} from '@cos/communication';

export interface NotificationRecord {
  id: string;
  clinic_id: string;
  user_id: string | null;
  appointment_id: string | null;
  channel: Channel;
  template_id: string | null;
  title: string;
  body: string;
  status: string;
  provider: string | null;
  provider_message_id: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  error_message: string | null;
  created_at: string;
}

export function providerConfigsFromEnv(): Partial<Record<string, ProviderConfig>> {
  return {
    resend: {
      apiKey: process.env.RESEND_API_KEY,
      from: process.env.RESEND_FROM,
      replyTo: process.env.RESEND_REPLY_TO,
    },
    twilio: {
      accountSid: process.env.TWILIO_ACCOUNT_SID,
      authToken: process.env.TWILIO_AUTH_TOKEN,
      fromNumber: process.env.TWILIO_FROM_NUMBER,
    },
    meta: {
      accessToken: process.env.META_WHATSAPP_ACCESS_TOKEN,
      phoneNumberId: process.env.META_WHATSAPP_PHONE_NUMBER_ID,
    },
  } as Partial<Record<string, ProviderConfig>>;
}

export interface DispatchContext {
  supabase: SupabaseClient;
  clinicId: string;
  notificationId: string;
  channel: Channel;
}

/**
 * Sends a notification through the provider chain and updates the DB row.
 * Resolves per-clinic WhatsApp configuration from whatsapp_config when dispatching WhatsApp.
 * Always returns a result — never throws.
 */
export async function dispatchAndRecord(ctx: DispatchContext, to: string, title: string, body: string): Promise<DispatchResult> {
  const configs = providerConfigsFromEnv();

  if (ctx.channel === 'whatsapp') {
    const { data: waConfig } = await ctx.supabase
      .from('whatsapp_config')
      .select('is_active, phone_number_id, api_key')
      .eq('clinic_id', ctx.clinicId)
      .maybeSingle();

    const row = waConfig as {
      is_active?: boolean | null;
      phone_number_id?: string | null;
      api_key?: string | null;
    } | null;

    if (row) {
      if (row.is_active === false) {
        configs.meta = {};
      } else {
        const envMeta = (configs.meta ?? {}) as { accessToken?: string; phoneNumberId?: string };
        configs.meta = {
          accessToken: row.api_key?.trim() || envMeta.accessToken,
          phoneNumberId: row.phone_number_id?.trim() || envMeta.phoneNumberId,
        };
      }
    }
  }

  const result = await sendViaChannel(ctx.channel, { to, subject: title, body }, configs);

  const update: Record<string, unknown> = {
    provider: result.provider,
    provider_message_id: result.providerMessageId ?? null,
    sent_at: result.success ? new Date().toISOString() : null,
    error_message: result.success ? null : (result.error ?? 'Unknown provider error'),
    status: result.success ? 'sent' : 'failed',
  };

  await ctx.supabase.from('notifications').update(update).eq('id', ctx.notificationId).eq('clinic_id', ctx.clinicId);

  return result;
}

export interface BuildVariablesParams {
  patient?: { name?: string | null; phone?: string | null; email?: string | null } | null;
  doctor?: { name?: string | null } | null;
  service?: { name?: string | null; name_ar?: string | null } | null;
  clinic?: { name?: string | null; phone?: string | null } | null;
  appointment?: { start_time?: string | null; end_time?: string | null } | null;
  clinicTimezone?: string | null;
}

/**
 * Builds template variables from joined entities. Pure function.
 * Dates are rendered in the clinic timezone when provided (Intl API).
 */
export function buildTemplateVariables(params: BuildVariablesParams): Record<string, string> {
  const vars: Record<string, string> = {};

  if (params.patient?.name) vars.patient_name = params.patient.name;
  if (params.patient?.phone) vars.patient_phone = params.patient.phone;
  if (params.patient?.email) vars.patient_email = params.patient.email;
  if (params.doctor?.name) vars.doctor_name = params.doctor.name;
  if (params.service?.name) vars.service_name = params.service.name;
  if (params.clinic?.name) vars.clinic_name = params.clinic.name;
  if (params.clinic?.phone) vars.clinic_phone = params.clinic.phone;

  if (params.appointment?.start_time) {
    const start = new Date(params.appointment.start_time);
    const tz = params.clinicTimezone ?? undefined;
    const tzOpts = (tz ? { timeZone: tz } : {}) as Intl.DateTimeFormatOptions;
    try {
      vars.appointment_date = new Intl.DateTimeFormat('en-CA', { ...tzOpts, year: 'numeric', month: '2-digit', day: '2-digit' }).format(start);
      vars.appointment_time = new Intl.DateTimeFormat('en-GB', { ...tzOpts, hour: '2-digit', minute: '2-digit', hour12: false }).format(start);
    } catch {
      vars.appointment_date = start.toISOString().slice(0, 10);
      vars.appointment_time = start.toISOString().slice(11, 16);
    }
  }

  return vars;
}
