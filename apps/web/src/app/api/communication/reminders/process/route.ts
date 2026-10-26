export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { badRequest } from '@/lib/api/errors';
import { renderTemplateStrict } from '@cos/communication';
import { buildTemplateVariables, dispatchAndRecord } from '@/lib/communication/engine';
import { trackUsage } from '@/lib/billing/enforce';
import type { UsageCounterType } from '@cos/shared';

const CHANNEL_COUNTER: Record<string, UsageCounterType> = {
  email: 'emails',
  sms: 'sms_messages',
  whatsapp: 'whatsapp_messages',
};

const BATCH_LIMIT = 50;

export async function POST(request: NextRequest) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();

    const url = new URL(request.url);
    const limit = Math.min(parseInt(url.searchParams.get('limit') || String(BATCH_LIMIT)), BATCH_LIMIT);

    const { data: jobs, error: jobsError } = await supabase
      .from('jobs')
      .select('*')
      .eq('clinic_id', clinicId)
      .eq('type', 'appointment_reminder')
      .eq('status', 'pending')
      .lte('scheduled_at', new Date().toISOString())
      .order('scheduled_at', { ascending: true })
      .limit(limit);

    if (jobsError) return badRequest(jobsError.message);
    if (!jobs || jobs.length === 0) return NextResponse.json({ processed: 0, skipped: 0, failed: 0, details: [] });

    const results: Array<{ job_id: string; status: string; channel?: string; error?: string }> = [];
    let processed = 0;
    let skipped = 0;
    let failed = 0;

    for (const job of jobs) {
      const payload = job.payload as {
        appointment_id?: string;
        patient_id?: string;
        channel?: string;
        template_code?: string;
      };

      if (!payload?.appointment_id || !payload?.patient_id || !payload?.channel) {
        await supabase.from('jobs').update({ status: 'failed', error_message: 'Malformed payload' }).eq('id', job.id);
        failed += 1;
        results.push({ job_id: job.id, status: 'failed', error: 'Malformed payload' });
        continue;
      }

      const appointment = await supabase
        .from('appointments')
        .select('id, start_time, status')
        .eq('id', payload.appointment_id)
        .eq('clinic_id', clinicId)
        .single();

      if (!appointment.data || !['pending', 'confirmed'].includes(appointment.data.status)) {
        await supabase.from('jobs').update({ status: 'completed', error_message: 'Appointment no longer active' }).eq('id', job.id);
        skipped += 1;
        results.push({ job_id: job.id, status: 'completed', error: 'Appointment no longer active' });
        continue;
      }

      const [patient, template, clinic] = await Promise.all([
        supabase.from('patients').select('id, name, phone, email').eq('id', payload.patient_id).eq('clinic_id', clinicId).single(),
        supabase
          .from('notification_templates')
          .select('*')
          .eq('code', payload.template_code ?? 'appointment_reminder')
          .eq('channel', payload.channel)
          .or(`clinic_id.eq.${clinicId},clinic_id.is.null`)
          .single(),
        supabase.from('clinics').select('name, phone').eq('id', clinicId).single(),
      ]);

      if (!patient.data || !template.data) {
        await supabase.from('jobs').update({ status: 'failed', error_message: 'Patient or template not found' }).eq('id', job.id);
        failed += 1;
        results.push({ job_id: job.id, status: 'failed', error: 'Patient or template not found' });
        continue;
      }

      const vars = buildTemplateVariables({
        patient: patient.data,
        clinic: clinic.data ?? null,
        appointment: appointment.data ? { start_time: appointment.data.start_time } : null,
      });

      const { rendered, missing } = renderTemplateStrict(template.data.body, vars);
      const destination = payload.channel === 'email' ? patient.data.email : patient.data.phone;
      if (!destination || missing.length > 0) {
        await supabase.from('jobs').update({ status: 'failed', error_message: 'Missing destination or variables' }).eq('id', job.id);
        failed += 1;
        results.push({ job_id: job.id, status: 'failed', error: 'Missing destination or variables' });
        continue;
      }

      const { data: notification } = await supabase
        .from('notifications')
        .insert({
          clinic_id: clinicId,
          appointment_id: payload.appointment_id,
          channel: payload.channel,
          template_id: template.data.id,
          title: template.data.subject ?? template.data.code,
          body: rendered,
          status: 'pending',
        })
        .select()
        .single();

      if (!notification) {
        await supabase.from('jobs').update({ status: 'failed', error_message: 'Failed to create notification' }).eq('id', job.id);
        failed += 1;
        results.push({ job_id: job.id, status: 'failed', error: 'Failed to create notification' });
        continue;
      }

      const result = await dispatchAndRecord(
        { supabase, clinicId, notificationId: notification.id, channel: payload.channel as 'email' | 'sms' | 'whatsapp' },
        destination,
        notification.title,
        rendered,
      );

      const jobUpdate: Record<string, unknown> = {
        status: result.success ? 'completed' : 'failed',
        completed_at: result.success ? new Date().toISOString() : null,
        retry_count: job.retry_count ?? 0,
      };
      if (!result.success) jobUpdate.error_message = result.error ?? 'Provider failure';
      await supabase.from('jobs').update(jobUpdate).eq('id', job.id);

      if (result.success) {
        processed += 1;
        const counterType = CHANNEL_COUNTER[payload.channel];
        if (counterType) await trackUsage(clinicId, counterType);
      } else {
        failed += 1;
      }
      results.push({ job_id: job.id, status: jobUpdate.status as string, channel: payload.channel });
    }

    return NextResponse.json({ processed, skipped, failed, details: results });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
