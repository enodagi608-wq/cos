// COS Notification Sender — Supabase Edge Function
import { createSupabaseClient } from '../_shared/supabase.ts';
import { corsHeaders, handleCors } from '../_shared/cors.ts';

interface SendNotificationPayload {
  notification_id?: string;
  clinic_id?: string;
  channel?: 'email' | 'sms' | 'whatsapp';
  to?: string;
  title?: string;
  body?: string;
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
    const payload: SendNotificationPayload = await req.json().catch(() => ({}));
    const { notification_id } = payload;

    if (!notification_id && (!payload.channel || !payload.to || !payload.body)) {
      return new Response(
        JSON.stringify({ error: 'Missing notification_id or required dispatch fields (channel, to, body)' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    let channel = payload.channel;
    let to = payload.to;
    let title = payload.title ?? 'Notification';
    let body = payload.body ?? '';
    let clinicId = payload.clinic_id;

    if (notification_id) {
      const { data: notif, error: notifError } = await supabase
        .from('notifications')
        .select('*')
        .eq('id', notification_id)
        .single();

      if (notifError || !notif) {
        return new Response(JSON.stringify({ error: 'Notification not found' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Idempotency: if already sent, do not re-send
      if (notif.status === 'sent') {
        return new Response(
          JSON.stringify({ success: true, message: 'Notification already sent', id: notification_id }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      channel = notif.channel;
      title = notif.title ?? title;
      body = notif.body ?? body;
      clinicId = notif.clinic_id;

      // Determine recipient contact info if not provided in payload
      if (!to && notif.patient_id) {
        const { data: patient } = await supabase
          .from('patients')
          .select('phone, email')
          .eq('id', notif.patient_id)
          .single();
        to = channel === 'email' ? patient?.email : patient?.phone;
      }
    }

    if (!to) {
      if (notification_id) {
        await supabase
          .from('notifications')
          .update({ status: 'failed', error_message: 'Recipient contact information missing' })
          .eq('id', notification_id);
      }
      return new Response(
        JSON.stringify({ error: 'Recipient address/phone not found' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Provider Dispatch
    let providerName = 'console';
    let providerMessageId: string | null = null;
    let dispatchSuccess = false;
    let dispatchError: string | null = null;

    if (channel === 'email') {
      const resendKey = Deno.env.get('RESEND_API_KEY');
      if (resendKey) {
        providerName = 'resend';
        const fromEmail = Deno.env.get('RESEND_FROM') ?? 'noreply@cos.nilelink.app';
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [to],
            subject: title,
            html: `<p>${body.replace(/\n/g, '<br/>')}</p>`,
          }),
        });
        const resJson = await res.json().catch(() => ({}));
        if (res.ok) {
          dispatchSuccess = true;
          providerMessageId = resJson.id ?? null;
        } else {
          dispatchError = resJson.message ?? `Resend error: ${res.status}`;
        }
      } else {
        // Fallback / mock mode
        console.log(`[EMAIL DISPATCH] To: ${to}, Subject: ${title}`);
        dispatchSuccess = true;
        providerMessageId = `mock_email_${Date.now()}`;
      }
    } else if (channel === 'whatsapp') {
      let metaToken = Deno.env.get('META_WHATSAPP_ACCESS_TOKEN');
      let phoneId = Deno.env.get('META_WHATSAPP_PHONE_NUMBER_ID');
      let clinicWaInactive = false;

      if (clinicId) {
        const { data: waConfig } = await supabase
          .from('whatsapp_config')
          .select('is_active, phone_number_id, api_key')
          .eq('clinic_id', clinicId)
          .maybeSingle();

        if (waConfig) {
          if (waConfig.is_active === false) {
            clinicWaInactive = true;
          } else {
            if (typeof waConfig.api_key === 'string' && waConfig.api_key.trim().length > 0) {
              metaToken = waConfig.api_key.trim();
            }
            if (typeof waConfig.phone_number_id === 'string' && waConfig.phone_number_id.trim().length > 0) {
              phoneId = waConfig.phone_number_id.trim();
            }
          }
        }
      }

      if (clinicWaInactive) {
        providerName = 'meta';
        dispatchSuccess = false;
        dispatchError = 'WhatsApp integration is inactive for this clinic';
      } else if (metaToken && phoneId) {
        providerName = 'meta';
        const formattedTo = to.replace(/[^0-9]/g, '');
        const res = await fetch(`https://graph.facebook.com/v18.0/${phoneId}/messages`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${metaToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: formattedTo,
            type: 'text',
            text: { body },
          }),
        });
        const resJson = await res.json().catch(() => ({}));
        if (res.ok) {
          dispatchSuccess = true;
          providerMessageId = resJson.messages?.[0]?.id ?? null;
        } else {
          dispatchError = resJson.error?.message ?? `WhatsApp error: ${res.status}`;
        }
      } else {
        console.log(`[WHATSAPP DISPATCH] To: ${to}, Body: ${body}`);
        dispatchSuccess = true;
        providerMessageId = `mock_wa_${Date.now()}`;
      }
    } else if (channel === 'sms') {
      const accountSid = Deno.env.get('TWILIO_ACCOUNT_SID');
      const authToken = Deno.env.get('TWILIO_AUTH_TOKEN');
      const fromNumber = Deno.env.get('TWILIO_FROM_NUMBER');
      if (accountSid && authToken && fromNumber) {
        providerName = 'twilio';
        const auth = btoa(`${accountSid}:${authToken}`);
        const formData = new URLSearchParams();
        formData.append('To', to);
        formData.append('From', fromNumber);
        formData.append('Body', body);

        const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
          method: 'POST',
          headers: {
            'Authorization': `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: formData.toString(),
        });
        const resJson = await res.json().catch(() => ({}));
        if (res.ok) {
          dispatchSuccess = true;
          providerMessageId = resJson.sid ?? null;
        } else {
          dispatchError = resJson.message ?? `Twilio error: ${res.status}`;
        }
      } else {
        console.log(`[SMS DISPATCH] To: ${to}, Body: ${body}`);
        dispatchSuccess = true;
        providerMessageId = `mock_sms_${Date.now()}`;
      }
    }

    // Record status in notifications table
    if (notification_id) {
      await supabase
        .from('notifications')
        .update({
          status: dispatchSuccess ? 'sent' : 'failed',
          provider: providerName,
          provider_message_id: providerMessageId,
          sent_at: dispatchSuccess ? new Date().toISOString() : null,
          error_message: dispatchError,
        })
        .eq('id', notification_id);
    }

    return new Response(
      JSON.stringify({
        success: dispatchSuccess,
        data: {
          notification_id,
          provider: providerName,
          provider_message_id: providerMessageId,
          error: dispatchError,
        },
      }),
      {
        status: dispatchSuccess ? 200 : 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ success: false, error: (error as Error).message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
