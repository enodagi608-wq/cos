export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { scheduleRemindersSchema } from '@/lib/validators/communication';
import { fromZodError, badRequest, notFound } from '@/lib/api/errors';
import { computeReminderSchedule, buildReminderJob, dedupeReminders, normalizeLeadTimes } from '@/lib/communication/reminders';
import { writeAuditLog } from '@/lib/audit';

const DEFAULT_LEAD_TIMES = [1440, 120];
const DEFAULT_CHANNELS = ['email', 'whatsapp'] as const;

export async function POST(request: NextRequest) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = scheduleRemindersSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const { appointment_id } = parsed.data;

    const { data: appointment, error: appointmentError } = await supabase
      .from('appointments')
      .select('id, patient_id, start_time, status, clinic_id')
      .eq('id', appointment_id)
      .eq('clinic_id', clinicId)
      .single();

    if (appointmentError || !appointment) return notFound('Appointment not found');
    if (!['pending', 'confirmed'].includes(appointment.status)) {
      return badRequest(`Reminders can only be scheduled for pending or confirmed appointments (status: ${appointment.status})`);
    }

    let settings: {
      reminder_enabled: boolean;
      reminder_lead_times: number[];
      reminder_channels: string[];
    } | null = null;

    const { data: existingSettings } = await supabase
      .from('clinic_communication_settings')
      .select('reminder_enabled, reminder_lead_times, reminder_channels')
      .eq('clinic_id', clinicId)
      .single();

    if (existingSettings) {
      settings = existingSettings;
    } else {
      settings = { reminder_enabled: true, reminder_lead_times: DEFAULT_LEAD_TIMES, reminder_channels: [...DEFAULT_CHANNELS] };
    }

    if (!settings.reminder_enabled) {
      return NextResponse.json({ data: [], message: 'Reminders are disabled for this clinic' });
    }

    const leadTimes = normalizeLeadTimes(settings.reminder_lead_times ?? DEFAULT_LEAD_TIMES);
    const schedule = computeReminderSchedule(appointment.start_time, leadTimes);

    if (schedule.length === 0) {
      return NextResponse.json({ data: [], message: 'No reminders due (appointment too soon)' });
    }

    const channels = (settings.reminder_channels ?? DEFAULT_CHANNELS).filter(
      (c) => c === 'email' || c === 'sms' || c === 'whatsapp',
    );

    const { data: existingJobs } = await supabase
      .from('jobs')
      .select('payload')
      .eq('clinic_id', clinicId)
      .eq('type', 'appointment_reminder')
      .eq('status', 'pending')
      .contains('payload', { appointment_id });

    const candidates = schedule.flatMap((s) =>
      channels.map((channel) =>
        buildReminderJob({
          appointmentId: appointment_id,
          clinicId,
          patientId: appointment.patient_id,
          channel: channel as 'email' | 'sms' | 'whatsapp',
          leadMinutes: s.leadMinutes,
          sendAt: s.sendAt,
          appointmentStart: appointment.start_time,
        }),
      ),
    );

    const fresh = dedupeReminders(existingJobs ?? [], candidates);
    if (fresh.length === 0) {
      return NextResponse.json({ data: [], message: 'Reminders already scheduled' });
    }

    const rows = fresh.map((job) => ({
      clinic_id: clinicId,
      type: job.type,
      status: job.status,
      payload: job.payload,
      scheduled_at: job.payload.scheduled_at,
    }));

    const { data: inserted, error } = await supabase.from('jobs').insert(rows).select();
    if (error) return badRequest(error.message);

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'CREATE',
      entity_type: 'reminder_job',
      entity_id: appointment_id,
      new_values: { count: inserted?.length ?? 0, channels, lead_times: leadTimes },
    });

    return NextResponse.json({ data: inserted ?? [], count: inserted?.length ?? 0 }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
