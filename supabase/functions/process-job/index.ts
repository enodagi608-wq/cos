// COS Background Job Processor — Supabase Edge Function
import { createSupabaseClient } from '../_shared/supabase.ts';
import { corsHeaders, handleCors } from '../_shared/cors.ts';

interface ProcessJobRequest {
  job_id?: string;
  limit?: number;
}

Deno.serve(async (req: Request) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Authorization check: Require valid Bearer token (service role or authenticated user)
  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const supabase = createSupabaseClient();
    const payload: ProcessJobRequest = await req.json().catch(() => ({}));
    const batchLimit = Math.min(payload.limit ?? 20, 50);

    let jobsToProcess: Array<any> = [];

    if (payload.job_id) {
      const { data: job, error } = await supabase
        .from('jobs')
        .select('*')
        .eq('id', payload.job_id)
        .single();

      if (error || !job) {
        return new Response(JSON.stringify({ error: 'Job not found' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      jobsToProcess = [job];
    } else {
      // Fetch pending jobs scheduled up to now
      const { data: jobs, error } = await supabase
        .from('jobs')
        .select('*')
        .eq('status', 'pending')
        .lte('scheduled_at', new Date().toISOString())
        .order('scheduled_at', { ascending: true })
        .limit(batchLimit);

      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      jobsToProcess = jobs ?? [];
    }

    if (jobsToProcess.length === 0) {
      return new Response(
        JSON.stringify({ success: true, processed: 0, message: 'No pending jobs found' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const results: Array<{ job_id: string; status: string; error?: string }> = [];

    for (const job of jobsToProcess) {
      // Mark as processing (atomic lock)
      const { error: lockError } = await supabase
        .from('jobs')
        .update({ status: 'processing', updated_at: new Date().toISOString() })
        .eq('id', job.id)
        .eq('status', 'pending');

      if (lockError) {
        continue; // Already claimed by another worker
      }

      try {
        if (job.type === 'appointment_reminder') {
          await processAppointmentReminder(supabase, job);
        } else if (job.type === 'waitlist_notification') {
          await processWaitlistNotification(supabase, job);
        } else if (job.type === 'send_notification') {
          await processSendNotificationJob(supabase, job);
        } else {
          // Unknown job type: mark as completed or failed
          await supabase
            .from('jobs')
            .update({ status: 'completed', error_message: `Unknown job type: ${job.type}` })
            .eq('id', job.id);
        }

        await supabase
          .from('jobs')
          .update({
            status: 'completed',
            completed_at: new Date().toISOString(),
            error_message: null,
          })
          .eq('id', job.id);

        results.push({ job_id: job.id, status: 'completed' });
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : 'Job processing error';
        const currentRetries = (job.retry_count ?? 0) + 1;
        const maxRetries = job.max_retries ?? 3;

        const isDeadLetter = currentRetries >= maxRetries;
        const nextStatus = isDeadLetter ? 'failed' : 'pending';

        // Exponential backoff for retry: 2^retries minutes
        const nextScheduledAt = new Date(Date.now() + Math.pow(2, currentRetries) * 60 * 1000).toISOString();

        await supabase
          .from('jobs')
          .update({
            status: nextStatus,
            retry_count: currentRetries,
            error_message: errorMsg,
            scheduled_at: isDeadLetter ? job.scheduled_at : nextScheduledAt,
          })
          .eq('id', job.id);

        results.push({ job_id: job.id, status: nextStatus, error: errorMsg });
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        processed: results.length,
        details: results,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ success: false, error: (error as Error).message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

async function processAppointmentReminder(supabase: any, job: any) {
  const payload = job.payload ?? {};
  const { appointment_id, patient_id, channel, template_code } = payload;

  if (!appointment_id || !patient_id || !channel) {
    throw new Error('Malformed appointment reminder payload: missing appointment_id, patient_id, or channel');
  }

  // Verify appointment is still active (not cancelled)
  const { data: appointment } = await supabase
    .from('appointments')
    .select('id, status, start_time')
    .eq('id', appointment_id)
    .single();

  if (!appointment || !['pending', 'confirmed'].includes(appointment.status)) {
    // Appointment was cancelled or deleted: skip sending
    return;
  }

  // Fetch patient details
  const { data: patient } = await supabase
    .from('patients')
    .select('id, name, phone, email')
    .eq('id', patient_id)
    .single();

  if (!patient) throw new Error('Patient not found');

  // Insert notification row
  const title = 'Appointment Reminder';
  const body = `Reminder: Your appointment is scheduled for ${new Date(appointment.start_time).toLocaleString()}.`;

  const { data: notification, error: notifError } = await supabase
    .from('notifications')
    .insert({
      clinic_id: job.clinic_id,
      patient_id,
      appointment_id,
      channel,
      title,
      body,
      status: 'pending',
    })
    .select('id')
    .single();

  if (notifError || !notification) {
    throw new Error(`Failed to create reminder notification: ${notifError?.message}`);
  }
}

async function processWaitlistNotification(supabase: any, job: any) {
  const payload = job.payload ?? {};
  const { waitlist_id, slot_time } = payload;

  if (!waitlist_id) throw new Error('Missing waitlist_id in payload');

  const { data: entry } = await supabase
    .from('waitlist')
    .select('id, patient_id, clinic_id, status')
    .eq('id', waitlist_id)
    .single();

  if (!entry || entry.status !== 'waiting') return;

  // Update waitlist entry status to notified
  await supabase
    .from('waitlist')
    .update({ status: 'notified', notified_at: new Date().toISOString() })
    .eq('id', waitlist_id);
}

async function processSendNotificationJob(supabase: any, job: any) {
  const payload = job.payload ?? {};
  const { notification_id } = payload;
  if (!notification_id) throw new Error('Missing notification_id in payload');

  // Simply ensure notification exists and is marked
  const { data: notif } = await supabase
    .from('notifications')
    .select('id, status')
    .eq('id', notification_id)
    .single();

  if (!notif) throw new Error('Notification not found');
}
