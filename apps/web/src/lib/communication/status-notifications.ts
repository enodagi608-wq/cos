import type { SupabaseClient } from '@supabase/supabase-js';
import { renderTemplate, normalizePhoneNumber } from '@cos/communication';
import type { AppointmentStatus } from '@/lib/validators/appointment';
import { enforceQuota, trackUsage, QuotaExceededError } from '@/lib/billing/enforce';
import { buildTemplateVariables, dispatchAndRecord } from './engine';

export type NotifiableAppointmentStatus = Exclude<AppointmentStatus, 'draft' | 'pending'>;

const NOTIFIABLE_STATUSES = new Set<string>([
  'confirmed',
  'checked_in',
  'waiting',
  'in_progress',
  'completed',
  'cancelled',
  'no_show',
  'rescheduled',
]);

export function isNotifiableStatus(status: string): status is NotifiableAppointmentStatus {
  return NOTIFIABLE_STATUSES.has(status);
}

export function hasEnvWhatsAppCredentials(): boolean {
  return Boolean(
    process.env.META_WHATSAPP_ACCESS_TOKEN?.trim() &&
      process.env.META_WHATSAPP_PHONE_NUMBER_ID?.trim(),
  );
}

/**
 * Normalizes local Lebanese phone numbers (e.g. 03 123 456, 70 123 456, 00961...)
 * to Twilio-compatible E.164 (+961...) while preserving already-international numbers.
 */
export function normalizeSmsDestination(phone: string | null | undefined): string {
  const normalized = normalizePhoneNumber(phone ?? '');
  if (!normalized) return '';
  if (normalized.startsWith('+')) return normalized;
  if (normalized.startsWith('00') && normalized.length > 4) {
    return `+${normalized.slice(2)}`;
  }
  if (/^961(?:[13-9]\d{6}|(?:7[01689]|81)\d{6})$/.test(normalized)) {
    return `+${normalized}`;
  }
  const localSeven = normalized.match(/^0?([13-9]\d{6})$/);
  if (localSeven?.[1]) {
    return `+961${localSeven[1]}`;
  }
  const localMobileEight = normalized.match(/^0?((?:7[01689]|81)\d{6})$/);
  if (localMobileEight?.[1]) {
    return `+961${localMobileEight[1]}`;
  }
  return normalized;
}

export interface StatusNotificationInput {
  clinicId: string;
  appointmentId: string;
  fromStatus?: string | null;
  toStatus: AppointmentStatus;
  startTime: string;
  patientId: string;
  doctorId: string;
  serviceId: string;
  appointmentNumber?: string | null;
  cancellationReason?: string | null;
}

export type BookingConfirmationNotificationInput = Omit<StatusNotificationInput, 'fromStatus' | 'toStatus' | 'cancellationReason'>;

export interface ChannelNotificationOutcome {
  sent: boolean;
  skipped: boolean;
  reason?: string;
  provider?: string;
  providerMessageId?: string;
  notificationId?: string;
  error?: string;
}

export interface StatusNotificationOutcome extends ChannelNotificationOutcome {
  whatsapp?: ChannelNotificationOutcome;
}

const DEFAULT_TITLES: Record<'en' | 'ar', Record<NotifiableAppointmentStatus, string>> = {
  en: {
    confirmed: 'Appointment Confirmed',
    checked_in: 'Checked In',
    waiting: 'In Waiting Queue',
    in_progress: 'Consultation Started',
    completed: 'Visit Completed',
    cancelled: 'Appointment Cancelled',
    no_show: 'Missed Appointment',
    rescheduled: 'Appointment Rescheduled',
  },
  ar: {
    confirmed: 'تم تأكيد الموعد',
    checked_in: 'تم تسجيل الحضور',
    waiting: 'في قائمة الانتظار',
    in_progress: 'بدأت الزيارة',
    completed: 'اكتملت الزيارة',
    cancelled: 'تم إلغاء الموعد',
    no_show: 'موعد فائت',
    rescheduled: 'تمت إعادة جدولة الموعد',
  },
};

export function buildStatusSmsMessage(
  status: NotifiableAppointmentStatus,
  lang: 'en' | 'ar',
  vars: Record<string, string>,
): { title: string; body: string } {
  const patient = vars.patient_name || (lang === 'ar' ? 'المريض العزيز' : 'Patient');
  const clinic = vars.clinic_name || 'COS Clinic';
  const doctor = vars.doctor_name ? (lang === 'ar' ? `د. ${vars.doctor_name}` : `Dr. ${vars.doctor_name}`) : '';
  const date = vars.appointment_date || '';
  const time = vars.appointment_time || '';
  const phone = vars.clinic_phone || '';
  const title = DEFAULT_TITLES[lang][status];

  if (lang === 'ar') {
    const withDoctor = doctor ? ` مع ${doctor}` : '';
    const dateTime = [date, time].filter(Boolean).join(' الساعة ');
    const contact = phone ? ` للاستفسار: ${phone}` : '';

    switch (status) {
      case 'confirmed':
        return { title, body: `مرحباً ${patient}، تم تأكيد موعدك في ${clinic}${withDoctor}${dateTime ? ` يوم ${dateTime}` : ''}.${contact}` };
      case 'checked_in':
        return { title, body: `مرحباً ${patient}، تم تسجيل حضورك في ${clinic}${withDoctor}${time ? ` لموعد الساعة ${time}` : ''}.` };
      case 'waiting':
        return { title, body: `مرحباً ${patient}، أنت الآن في قائمة الانتظار في ${clinic}${doctor ? ` وسيرىك ${doctor} قريباً` : ''}.` };
      case 'in_progress':
        return { title, body: `مرحباً ${patient}، بدأت استشارتك الآن في ${clinic}${withDoctor}.` };
      case 'completed':
        return { title, body: `شكراً لزيارتك ${clinic}، ${patient}. نتمنى لك دوام الصحة.${contact}` };
      case 'cancelled':
        return { title, body: `مرحباً ${patient}، تم إلغاء موعدك في ${clinic}${dateTime ? ` (${dateTime})` : ''}.${phone ? ` لإعادة الحجز اتصل على ${phone}.` : ''}` };
      case 'no_show':
        return { title, body: `مرحباً ${patient}، فاتك موعدك في ${clinic}${dateTime ? ` (${dateTime})` : ''}.${phone ? ` لإعادة الجدولة اتصل على ${phone}.` : ''}` };
      case 'rescheduled':
        return { title, body: `مرحباً ${patient}، تمت إعادة جدولة موعدك في ${clinic}${withDoctor}${dateTime ? ` إلى ${dateTime}` : ''}.${contact}` };
    }
  }

  const withDoctor = doctor ? ` with ${doctor}` : '';
  const dateTime = date && time ? ` on ${date} at ${time}` : date ? ` on ${date}` : time ? ` at ${time}` : '';
  const contact = phone ? ` Call ${phone} for help.` : '';

  switch (status) {
    case 'confirmed':
      return { title, body: `Hello ${patient}, your appointment at ${clinic}${withDoctor} is confirmed for${dateTime || ' your scheduled time'}.${contact}` };
    case 'checked_in':
      return { title, body: `Hello ${patient}, you are checked in at ${clinic}${withDoctor}${time ? ` for your ${time} visit` : ''}.` };
    case 'waiting':
      return { title, body: `Hello ${patient}, you are in the waiting queue at ${clinic}${doctor ? ` — ${doctor} will see you shortly` : ''}.` };
    case 'in_progress':
      return { title, body: `Hello ${patient}, your consultation at ${clinic}${withDoctor} is now starting.` };
    case 'completed':
      return { title, body: `Thank you for visiting ${clinic}, ${patient}. Wishing you good health.${contact}` };
    case 'cancelled':
      return { title, body: `Hello ${patient}, your appointment at ${clinic}${dateTime} has been cancelled.${phone ? ` Call ${phone} to rebook.` : ''}` };
    case 'no_show':
      return { title, body: `Hello ${patient}, you missed your appointment at ${clinic}${dateTime}.${phone ? ` Call ${phone} to reschedule.` : ''}` };
    case 'rescheduled':
      return { title, body: `Hello ${patient}, your appointment at ${clinic}${withDoctor} has been rescheduled to${dateTime || ' a new time'}.${contact}` };
  }
}

async function resolveChannelTemplate(
  supabase: SupabaseClient,
  clinicId: string,
  channel: 'sms' | 'whatsapp',
  toStatus: NotifiableAppointmentStatus,
  lang: 'en' | 'ar',
  vars: Record<string, string>,
): Promise<{ templateId: string | null; title: string; body: string }> {
  const statusTemplateCode = `appointment_status_${toStatus}`;
  const legacyCodes: Record<string, string> = {
    confirmed: 'appointment_confirmation',
    cancelled: 'appointment_cancelled',
    rescheduled: 'appointment_rescheduled',
  };
  const fallbackCode = legacyCodes[toStatus];
  const codeFilter = fallbackCode
    ? `code.eq.${statusTemplateCode},code.eq.${fallbackCode}`
    : `code.eq.${statusTemplateCode}`;

  const { data: templates } = await supabase
    .from('notification_templates')
    .select('id, clinic_id, code, subject, body')
    .eq('channel', channel)
    .eq('is_active', true)
    .or(codeFilter)
    .or(`clinic_id.eq.${clinicId},clinic_id.is.null`)
    .limit(4);

  const list = (templates ?? []) as Array<{
    id: string;
    clinic_id: string | null;
    code?: string;
    subject?: string | null;
    body?: string | null;
  }>;

  const clinicSpecific =
    list.find((tpl) => tpl.clinic_id === clinicId && tpl.code === statusTemplateCode) ??
    list.find((tpl) => tpl.clinic_id === clinicId) ??
    null;
  const globalSpecific =
    list.find((tpl) => tpl.clinic_id === null && tpl.code === statusTemplateCode) ??
    list.find((tpl) => tpl.clinic_id === null) ??
    null;
  const template = clinicSpecific ?? globalSpecific;

  const fallback = buildStatusSmsMessage(toStatus, lang, vars);
  const title = template?.subject ? renderTemplate(template.subject, vars) : fallback.title;
  const body =
    clinicSpecific?.body
      ? renderTemplate(clinicSpecific.body, vars)
      : lang === 'en' && globalSpecific?.body
        ? renderTemplate(globalSpecific.body, vars)
        : fallback.body;

  return {
    templateId: template?.id ?? null,
    title,
    body,
  };
}

export async function notifyPatientOnAppointmentStatusChange(
  supabase: SupabaseClient,
  input: StatusNotificationInput,
): Promise<StatusNotificationOutcome> {
  if (!isNotifiableStatus(input.toStatus)) {
    return { sent: false, skipped: true, reason: 'non_notifiable_status' };
  }

  if (input.fromStatus && input.fromStatus === input.toStatus) {
    return { sent: false, skipped: true, reason: 'unchanged_status' };
  }

  const [settingsRes, whatsappConfigRes, patientRes, doctorRes, serviceRes, clinicRes] = await Promise.all([
    supabase
      .from('clinic_communication_settings')
      .select('send_confirmation, send_cancellation, send_reschedule, send_status_sms, send_status_whatsapp')
      .eq('clinic_id', input.clinicId)
      .maybeSingle(),
    supabase
      .from('whatsapp_config')
      .select('is_active, whatsapp_number, phone_number_id, api_key, auto_notify_whatsapp')
      .eq('clinic_id', input.clinicId)
      .maybeSingle(),
    supabase
      .from('patients')
      .select('id, name, phone, email, language, communication_preferences, consent_for_contact')
      .eq('id', input.patientId)
      .eq('clinic_id', input.clinicId)
      .is('deleted_at', null)
      .maybeSingle(),
    supabase
      .from('doctors')
      .select('id, name')
      .eq('id', input.doctorId)
      .eq('clinic_id', input.clinicId)
      .maybeSingle(),
    supabase
      .from('services')
      .select('id, name, name_ar')
      .eq('id', input.serviceId)
      .eq('clinic_id', input.clinicId)
      .maybeSingle(),
    supabase
      .from('clinics')
      .select('id, name, phone, timezone')
      .eq('id', input.clinicId)
      .maybeSingle(),
  ]);

  const settings = settingsRes.data as {
    send_confirmation?: boolean;
    send_cancellation?: boolean;
    send_reschedule?: boolean;
    send_status_sms?: boolean;
    send_status_whatsapp?: boolean;
  } | null;

  const waConfig = whatsappConfigRes.data as {
    is_active?: boolean | null;
    whatsapp_number?: string | null;
    phone_number_id?: string | null;
    api_key?: string | null;
    auto_notify_whatsapp?: boolean | null;
  } | null;

  if (input.toStatus === 'confirmed' && settings?.send_confirmation === false) {
    return { sent: false, skipped: true, reason: 'confirmation_disabled' };
  }
  if (input.toStatus === 'cancelled' && settings?.send_cancellation === false) {
    return { sent: false, skipped: true, reason: 'cancellation_disabled' };
  }
  if (input.toStatus === 'rescheduled' && settings?.send_reschedule === false) {
    return { sent: false, skipped: true, reason: 'reschedule_disabled' };
  }

  const smsSettingsEnabled = settings?.send_status_sms !== false;
  const waExplicitlyDisabled = waConfig?.is_active === false || waConfig?.auto_notify_whatsapp === false;
  const waClinicActive = !waExplicitlyDisabled && (waConfig?.is_active === true || hasEnvWhatsAppCredentials());
  const waSettingsEnabled = settings?.send_status_whatsapp !== false;
  const waEligibleByClinic = waClinicActive && waSettingsEnabled;

  if (!smsSettingsEnabled && !waEligibleByClinic) {
    return { sent: false, skipped: true, reason: 'disabled_by_clinic_settings' };
  }

  const patient = patientRes.data as {
    id: string;
    name?: string | null;
    phone?: string | null;
    email?: string | null;
    language?: string | null;
    communication_preferences?: { sms?: boolean; email?: boolean; whatsapp?: boolean } | null;
    consent_for_contact?: boolean | null;
  } | null;

  if (patient?.consent_for_contact === false) {
    return { sent: false, skipped: true, reason: 'consent_revoked' };
  }

  const smsPatientOptIn = patient?.communication_preferences?.sms !== false;
  const waPatientOptIn = patient?.communication_preferences?.whatsapp !== false;

  if (!smsPatientOptIn && (!waEligibleByClinic || !waPatientOptIn)) {
    return { sent: false, skipped: true, reason: 'patient_sms_opted_out' };
  }

  const destination = normalizeSmsDestination(patient?.phone);
  if (!patient || !destination) {
    return { sent: false, skipped: true, reason: 'missing_phone' };
  }

  const clinic = clinicRes.data as { name?: string | null; phone?: string | null; timezone?: string | null } | null;
  const doctor = doctorRes.data as { name?: string | null } | null;
  const service = serviceRes.data as { name?: string | null; name_ar?: string | null } | null;
  const lang: 'en' | 'ar' = patient.language === 'ar' ? 'ar' : 'en';

  const vars = buildTemplateVariables({
    patient,
    doctor,
    service: service ? { name: lang === 'ar' && service.name_ar ? service.name_ar : service.name } : null,
    clinic,
    appointment: { start_time: input.startTime },
    clinicTimezone: clinic?.timezone ?? null,
  });

  if (input.appointmentNumber) vars.appointment_number = input.appointmentNumber;
  if (input.cancellationReason) vars.cancellation_reason = input.cancellationReason;
  if (waConfig?.whatsapp_number) vars.whatsapp_number = waConfig.whatsapp_number;

  // Dispatch SMS when enabled for both clinic and patient
  let smsOutcome: ChannelNotificationOutcome;
  if (!smsSettingsEnabled) {
    smsOutcome = { sent: false, skipped: true, reason: 'disabled_by_clinic_settings' };
  } else if (!smsPatientOptIn) {
    smsOutcome = { sent: false, skipped: true, reason: 'patient_sms_opted_out' };
  } else {
    let smsQuotaBlocked = false;
    try {
      await enforceQuota(input.clinicId, 'sms_messages');
    } catch (err) {
      if (err instanceof QuotaExceededError) {
        smsQuotaBlocked = true;
      }
    }

    if (smsQuotaBlocked) {
      smsOutcome = { sent: false, skipped: true, reason: 'quota_exceeded' };
    } else {
      const resolvedSms = await resolveChannelTemplate(
        supabase,
        input.clinicId,
        'sms',
        input.toStatus,
        lang,
        vars,
      );

      const { data: notification, error: insertError } = await supabase
        .from('notifications')
        .insert({
          clinic_id: input.clinicId,
          appointment_id: input.appointmentId,
          channel: 'sms',
          template_id: resolvedSms.templateId,
          title: resolvedSms.title,
          body: resolvedSms.body,
          status: 'pending',
          is_read: false,
        })
        .select('id')
        .single();

      if (insertError || !notification) {
        smsOutcome = {
          sent: false,
          skipped: false,
          error: insertError?.message ?? 'Failed to record notification',
        };
      } else {
        const result = await dispatchAndRecord(
          { supabase, clinicId: input.clinicId, notificationId: notification.id, channel: 'sms' },
          destination,
          resolvedSms.title,
          resolvedSms.body,
        );

        if (result.success) {
          await trackUsage(input.clinicId, 'sms_messages').catch(() => undefined);
        }

        smsOutcome = {
          sent: result.success,
          skipped: false,
          provider: result.provider,
          providerMessageId: result.providerMessageId,
          notificationId: notification.id,
          error: result.error,
        };
      }
    }
  }

  // Dispatch WhatsApp automatically when clinic WhatsApp Business config is active
  let whatsappOutcome: ChannelNotificationOutcome | undefined;
  if (waEligibleByClinic) {
    if (!waPatientOptIn) {
      whatsappOutcome = { sent: false, skipped: true, reason: 'patient_whatsapp_opted_out' };
    } else {
      let waQuotaBlocked = false;
      try {
        await enforceQuota(input.clinicId, 'whatsapp_messages');
      } catch (err) {
        if (err instanceof QuotaExceededError) {
          waQuotaBlocked = true;
        }
      }

      if (waQuotaBlocked) {
        whatsappOutcome = { sent: false, skipped: true, reason: 'whatsapp_quota_exceeded' };
      } else {
        const resolvedWa = await resolveChannelTemplate(
          supabase,
          input.clinicId,
          'whatsapp',
          input.toStatus,
          lang,
          vars,
        );

        const { data: waNotification, error: waInsertError } = await supabase
          .from('notifications')
          .insert({
            clinic_id: input.clinicId,
            appointment_id: input.appointmentId,
            channel: 'whatsapp',
            template_id: resolvedWa.templateId,
            title: resolvedWa.title,
            body: resolvedWa.body,
            status: 'pending',
            is_read: false,
          })
          .select('id')
          .single();

        if (waInsertError || !waNotification) {
          whatsappOutcome = {
            sent: false,
            skipped: false,
            error: waInsertError?.message ?? 'Failed to record WhatsApp notification',
          };
        } else {
          const waResult = await dispatchAndRecord(
            { supabase, clinicId: input.clinicId, notificationId: waNotification.id, channel: 'whatsapp' },
            destination,
            resolvedWa.title,
            resolvedWa.body,
          );

          if (waResult.success) {
            await trackUsage(input.clinicId, 'whatsapp_messages').catch(() => undefined);
          }

          whatsappOutcome = {
            sent: waResult.success,
            skipped: false,
            provider: waResult.provider,
            providerMessageId: waResult.providerMessageId,
            notificationId: waNotification.id,
            error: waResult.error,
          };
        }
      }
    }
  }

  // Preserve SMS-first top-level fields for existing callers, while reporting WhatsApp outcome cleanly.
  if (smsOutcome.skipped && whatsappOutcome && !whatsappOutcome.skipped) {
    return {
      ...whatsappOutcome,
      whatsapp: whatsappOutcome,
    };
  }

  return whatsappOutcome ? { ...smsOutcome, whatsapp: whatsappOutcome } : smsOutcome;
}

export async function notifyPatientOnBookingConfirmation(
  supabase: SupabaseClient,
  input: BookingConfirmationNotificationInput,
): Promise<StatusNotificationOutcome> {
  return notifyPatientOnAppointmentStatusChange(supabase, {
    ...input,
    fromStatus: null,
    toStatus: 'confirmed',
  });
}

