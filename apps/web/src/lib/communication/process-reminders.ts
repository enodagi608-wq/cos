import type { SupabaseClient } from '@supabase/supabase-js';
import { renderTemplate, renderTemplateStrict } from '@cos/communication';
import type { UsageCounterType } from '@cos/shared';
import { enforceQuota, QuotaExceededError, trackUsage } from '@/lib/billing/enforce';
import { buildTemplateVariables, dispatchAndRecord } from './engine';
import { hasEnvWhatsAppCredentials, normalizeSmsDestination } from './status-notifications';

const CHANNEL_COUNTER: Record<string, UsageCounterType> = {
  email: 'emails',
  sms: 'sms_messages',
  whatsapp: 'whatsapp_messages',
};

const DEFAULT_BATCH_LIMIT = 50;

export interface ReminderDetail {
  job_id: string;
  status: string;
  channel?: string;
  error?: string;
}

export interface ProcessRemindersResult {
  processed: number;
  skipped: number;
  failed: number;
  details: ReminderDetail[];
}

function buildFallbackReminderMessage(
  lang: 'en' | 'ar',
  channel: 'email' | 'sms' | 'whatsapp',
  vars: Record<string, string>,
): { title: string; body: string } {
  const patient = vars.patient_name || (lang === 'ar' ? 'المريض العزيز' : 'Patient');
  const clinic = vars.clinic_name || 'COS Clinic';
  const doctor = vars.doctor_name ? (lang === 'ar' ? ` مع د. ${vars.doctor_name}` : ` with Dr. ${vars.doctor_name}`) : '';
  const date = vars.appointment_date || '';
  const time = vars.appointment_time || '';
  const dateTime = date && time ? (lang === 'ar' ? `${date} الساعة ${time}` : `${date} at ${time}`) : date || time;

  if (lang === 'ar') {
    const title = `تذكير بالموعد — ${clinic}`;
    const body = `مرحباً ${patient}، تذكير بموعدك في ${clinic}${doctor}${dateTime ? ` يوم ${dateTime}` : ''}.`;
    return {
      title,
      body: channel === 'email' ? `<p>${body}</p>` : body,
    };
  }

  const title = `Appointment Reminder — ${clinic}`;
  const body = `Reminder ${patient}: you have an appointment at ${clinic}${dateTime ? ` on ${dateTime}` : ''}${doctor}.`;
  return {
    title,
    body: channel === 'email' ? `<p>${body}</p>` : body,
  };
}

export async function processPendingReminders(
  supabase: SupabaseClient,
  options: { clinicId?: string; limit?: number } = {},
): Promise<ProcessRemindersResult> {
  const limit = Math.min(Math.max(1, options.limit ?? DEFAULT_BATCH_LIMIT), 100);

  let jobsQuery = supabase
    .from('jobs')
    .select('*')
    .eq('type', 'appointment_reminder')
    .eq('status', 'pending')
    .lte('scheduled_at', new Date().toISOString())
    .order('scheduled_at', { ascending: true })
    .limit(limit);

  if (options.clinicId) {
    jobsQuery = jobsQuery.eq('clinic_id', options.clinicId);
  }

  const { data: jobs, error: jobsError } = await jobsQuery;
  if (jobsError || !jobs || jobs.length === 0) {
    return { processed: 0, skipped: 0, failed: 0, details: [] };
  }

  const details: ReminderDetail[] = [];
  let processed = 0;
  let skipped = 0;
  let failed = 0;

  for (const job of jobs) {
    const payload = job.payload as {
      appointment_id?: string;
      clinic_id?: string;
      patient_id?: string;
      channel?: 'email' | 'sms' | 'whatsapp';
      template_code?: string;
    };

    const jobClinicId = (job.clinic_id as string | null) ?? payload?.clinic_id ?? options.clinicId;
    const channel = payload?.channel;

    if (!jobClinicId || !payload?.appointment_id || !payload?.patient_id || !channel || !['email', 'sms', 'whatsapp'].includes(channel)) {
      await supabase.from('jobs').update({ status: 'failed', error_message: 'Malformed payload' }).eq('id', job.id);
      failed += 1;
      details.push({ job_id: job.id, status: 'failed', error: 'Malformed payload' });
      continue;
    }

    const { data: appointment } = await supabase
      .from('appointments')
      .select('id, start_time, status, doctor_id, service_id, appointment_number')
      .eq('id', payload.appointment_id)
      .eq('clinic_id', jobClinicId)
      .is('deleted_at', null)
      .maybeSingle();

    if (!appointment || !['pending', 'confirmed'].includes(appointment.status)) {
      await supabase
        .from('jobs')
        .update({ status: 'cancelled', error_message: 'Appointment no longer active' })
        .eq('id', job.id);
      skipped += 1;
      details.push({ job_id: job.id, status: 'cancelled', channel, error: 'Appointment no longer active' });
      continue;
    }

    const [patientRes, doctorRes, serviceRes, templatesRes, clinicRes, waRes] = await Promise.all([
      supabase
        .from('patients')
        .select('id, name, phone, email, language, communication_preferences, consent_for_contact')
        .eq('id', payload.patient_id)
        .eq('clinic_id', jobClinicId)
        .is('deleted_at', null)
        .maybeSingle(),
      appointment.doctor_id
        ? supabase.from('doctors').select('id, name').eq('id', appointment.doctor_id).eq('clinic_id', jobClinicId).maybeSingle()
        : Promise.resolve({ data: null }),
      appointment.service_id
        ? supabase.from('services').select('id, name, name_ar').eq('id', appointment.service_id).eq('clinic_id', jobClinicId).maybeSingle()
        : Promise.resolve({ data: null }),
      supabase
        .from('notification_templates')
        .select('id, clinic_id, code, subject, body')
        .eq('code', payload.template_code ?? 'appointment_reminder')
        .eq('channel', channel)
        .eq('is_active', true)
        .or(`clinic_id.eq.${jobClinicId},clinic_id.is.null`)
        .limit(4),
      supabase.from('clinics').select('id, name, phone, timezone').eq('id', jobClinicId).maybeSingle(),
      channel === 'whatsapp'
        ? supabase
            .from('whatsapp_config')
            .select('is_active, auto_notify_whatsapp')
            .eq('clinic_id', jobClinicId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const patient = patientRes.data as {
      id: string;
      name?: string | null;
      phone?: string | null;
      email?: string | null;
      language?: string | null;
      communication_preferences?: { email?: boolean; sms?: boolean; whatsapp?: boolean } | null;
      consent_for_contact?: boolean | null;
    } | null;

    if (!patient) {
      await supabase.from('jobs').update({ status: 'failed', error_message: 'Patient not found' }).eq('id', job.id);
      failed += 1;
      details.push({ job_id: job.id, status: 'failed', channel, error: 'Patient not found' });
      continue;
    }

    if (patient.consent_for_contact === false || patient.communication_preferences?.[channel] === false) {
      await supabase.from('jobs').update({ status: 'cancelled', error_message: 'Patient opted out' }).eq('id', job.id);
      skipped += 1;
      details.push({ job_id: job.id, status: 'cancelled', channel, error: 'Patient opted out' });
      continue;
    }

    if (channel === 'whatsapp') {
      const waCfg = waRes.data as { is_active?: boolean | null; auto_notify_whatsapp?: boolean | null } | null;
      const waExplicitlyDisabled = waCfg?.is_active === false || waCfg?.auto_notify_whatsapp === false;
      const waConfigured = waCfg?.is_active === true || hasEnvWhatsAppCredentials();
      if (waExplicitlyDisabled || !waConfigured) {
        await supabase
          .from('jobs')
          .update({ status: 'cancelled', error_message: 'WhatsApp reminders disabled or unconfigured' })
          .eq('id', job.id);
        skipped += 1;
        details.push({ job_id: job.id, status: 'cancelled', channel, error: 'WhatsApp reminders disabled' });
        continue;
      }
    }

    const destination =
      channel === 'email' ? (patient.email?.trim() ?? '') : normalizeSmsDestination(patient.phone);

    if (!destination) {
      await supabase.from('jobs').update({ status: 'failed', error_message: 'Missing destination' }).eq('id', job.id);
      failed += 1;
      details.push({ job_id: job.id, status: 'failed', channel, error: 'Missing destination' });
      continue;
    }

    const counterType = CHANNEL_COUNTER[channel];
    if (counterType) {
      let quotaBlocked = false;
      try {
        await enforceQuota(jobClinicId, counterType);
      } catch (err) {
        if (err instanceof QuotaExceededError) {
          quotaBlocked = true;
        }
      }
      if (quotaBlocked) {
        await supabase
          .from('jobs')
          .update({ status: 'cancelled', error_message: 'Clinic message quota exceeded' })
          .eq('id', job.id);
        skipped += 1;
        details.push({ job_id: job.id, status: 'cancelled', channel, error: 'Quota exceeded' });
        continue;
      }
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
      appointment: { start_time: appointment.start_time },
      clinicTimezone: clinic?.timezone ?? null,
    });
    if (appointment.appointment_number) {
      vars.appointment_number = appointment.appointment_number;
    }

    const templates = (templatesRes.data ?? []) as Array<{
      id: string;
      clinic_id: string | null;
      code: string;
      subject: string | null;
      body: string;
    }>;

    const clinicTemplate = templates.find((tpl) => tpl.clinic_id === jobClinicId) ?? null;
    const globalTemplate = templates.find((tpl) => tpl.clinic_id === null) ?? null;
    const chosenTemplate = clinicTemplate ?? (lang === 'en' ? globalTemplate : null);

    const fallback = buildFallbackReminderMessage(lang, channel, vars);
    let title = fallback.title;
    let body = fallback.body;
    let templateId: string | null = null;

    if (chosenTemplate?.body) {
      const strict = renderTemplateStrict(chosenTemplate.body, vars);
      if (strict.missing.length === 0) {
        body = strict.rendered;
        title = chosenTemplate.subject ? renderTemplate(chosenTemplate.subject, vars) : fallback.title;
        templateId = chosenTemplate.id;
      }
    }

    const { data: notification } = await supabase
      .from('notifications')
      .insert({
        clinic_id: jobClinicId,
        appointment_id: payload.appointment_id,
        channel,
        template_id: templateId,
        title,
        body,
        status: 'pending',
        is_read: false,
      })
      .select('id')
      .single();

    if (!notification) {
      await supabase.from('jobs').update({ status: 'failed', error_message: 'Failed to create notification' }).eq('id', job.id);
      failed += 1;
      details.push({ job_id: job.id, status: 'failed', channel, error: 'Failed to create notification' });
      continue;
    }

    const dispatchResult = await dispatchAndRecord(
      { supabase, clinicId: jobClinicId, notificationId: notification.id, channel },
      destination,
      title,
      body,
    );

    const jobUpdate: Record<string, unknown> = {
      status: dispatchResult.success ? 'completed' : 'failed',
      completed_at: dispatchResult.success ? new Date().toISOString() : null,
      retry_count: ((job.retry_count as number | null) ?? 0) + (dispatchResult.success ? 0 : 1),
    };
    if (!dispatchResult.success) {
      jobUpdate.error_message = dispatchResult.error ?? 'Provider failure';
    }
    await supabase.from('jobs').update(jobUpdate).eq('id', job.id);

    if (dispatchResult.success) {
      processed += 1;
      if (counterType) {
        await trackUsage(jobClinicId, counterType).catch(() => undefined);
      }
    } else {
      failed += 1;
    }

    details.push({
      job_id: job.id,
      status: jobUpdate.status as string,
      channel,
      error: dispatchResult.error,
    });
  }

  return { processed, skipped, failed, details };
}
