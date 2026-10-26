export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { sendNotificationSchema } from '@/lib/validators/communication';
import { fromZodError, badRequest, notFound } from '@/lib/api/errors';
import { renderTemplateStrict } from '@cos/communication';
import { buildTemplateVariables, dispatchAndRecord } from '@/lib/communication/engine';
import { writeAuditLog } from '@/lib/audit';
import { enforceQuota, trackUsage, QuotaExceededError } from '@/lib/billing/enforce';
import type { UsageCounterType } from '@cos/shared';

const CHANNEL_COUNTER: Record<string, UsageCounterType> = {
  email: 'emails',
  sms: 'sms_messages',
  whatsapp: 'whatsapp_messages',
};

export async function POST(request: NextRequest) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = sendNotificationSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const { patient_id, appointment_id, channel, template_id, variables } = parsed.data;

    const { data: patient, error: patientError } = await supabase
      .from('patients')
      .select('id, name, phone, email')
      .eq('id', patient_id)
      .eq('clinic_id', clinicId)
      .single();
    if (patientError || !patient) return notFound('Patient not found');

    const { data: template } = await supabase
      .from('notification_templates')
      .select('*')
      .eq('id', template_id)
      .or(`clinic_id.eq.${clinicId},clinic_id.is.null`)
      .single();
    if (!template) return notFound('Template not found');

    let appointment: { start_time: string } | null = null;
    let doctor: { name: string } | null = null;
    let service: { name: string } | null = null;

    if (appointment_id) {
      const { data: appt } = await supabase
        .from('appointments')
        .select('id, start_time, doctors:doctor_id (name), services:service_id (name)')
        .eq('id', appointment_id)
        .eq('clinic_id', clinicId)
        .single();
      if (!appt) return notFound('Appointment not found');
      appointment = appt;
      doctor = ((appt.doctors as { name: string }[] | null)?.at(0) as { name: string } | undefined) ?? null;
      service = ((appt.services as { name: string }[] | null)?.at(0) as { name: string } | undefined) ?? null;
    }

    const { data: clinic } = await supabase
      .from('clinics')
      .select('name, phone')
      .eq('id', clinicId)
      .single();

    const mergedVars = buildTemplateVariables({
      patient,
      doctor,
      service,
      clinic,
      appointment: appointment ? { start_time: appointment.start_time } : null,
    });

    const { rendered, missing } = renderTemplateStrict(template.body, { ...mergedVars, ...variables });
    if (missing.length > 0) {
      return badRequest(`Template variables missing: ${missing.join(', ')}`);
    }

    const destination = channel === 'email' ? patient.email : patient.phone;
    if (!destination) {
      return badRequest(`Patient has no ${channel === 'email' ? 'email address' : 'phone number'}`);
    }

    const counterType = CHANNEL_COUNTER[channel];
    if (counterType) {
      try {
        await enforceQuota(clinicId, counterType);
      } catch (quotaError) {
        if (quotaError instanceof QuotaExceededError) {
          return NextResponse.json(
            { code: 'QUOTA_EXCEEDED', message: `Monthly ${channel} limit reached for your plan.` },
            { status: 403 },
          );
        }
        throw quotaError;
      }
    }

    const title = template.subject ?? template.code;

    const { data: notification, error: insertError } = await supabase
      .from('notifications')
      .insert({
        clinic_id: clinicId,
        appointment_id: appointment_id ?? null,
        channel,
        template_id,
        title,
        body: rendered,
        status: 'pending',
      })
      .select()
      .single();

    if (insertError) return badRequest(insertError.message);

    const result = await dispatchAndRecord(
      { supabase, clinicId, notificationId: notification.id, channel },
      destination,
      title,
      rendered,
    );

    if (result.success && counterType) {
      await trackUsage(clinicId, counterType);
    }

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'CREATE',
      entity_type: 'notification',
      entity_id: notification.id,
      new_values: { channel, template_id, to: destination, status: result.success ? 'sent' : 'failed' },
    });

    return NextResponse.json({ ...notification, send_result: result }, { status: result.success ? 201 : 422 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
