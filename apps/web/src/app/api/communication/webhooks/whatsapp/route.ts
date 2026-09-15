import { NextRequest, NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase/service';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';

export const runtime = 'nodejs';

const WEBHOOK_VERIFY_TOKEN = process.env.META_WHATSAPP_WEBHOOK_VERIFY_TOKEN;
const WEBHOOK_SECRET = process.env.META_WHATSAPP_WEBHOOK_SECRET;

/**
 * Verify Meta webhook signature using HMAC-SHA256.
 * Meta sends the signature in the `X-Hub-Signature-256` header as `sha256=<hex>`.
 */
async function verifyMetaSignature(rawBody: string, signatureHeader: string | null): Promise<boolean> {
  if (!WEBHOOK_SECRET || !signatureHeader) return false;
  try {
    const expectedHex = signatureHeader.replace('sha256=', '');
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(WEBHOOK_SECRET),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(rawBody));
    const actualHex = Array.from(new Uint8Array(signature))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    if (expectedHex.length !== actualHex.length) return false;
    let diff = 0;
    for (let i = 0; i < expectedHex.length; i++) {
      diff |= expectedHex.charCodeAt(i) ^ actualHex.charCodeAt(i);
    }
    return diff === 0;
  } catch {
    return false;
  }
}

/**
 * GET — Meta webhook verification (hub.challenge handshake).
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');

  if (mode === 'subscribe' && token && WEBHOOK_VERIFY_TOKEN && token === WEBHOOK_VERIFY_TOKEN) {
    return new NextResponse(challenge ?? 'ok', { status: 200 });
  }

  return new NextResponse('Verification failed', { status: 403 });
}

/**
 * POST — inbound messages + delivery status callbacks.
 */
export async function POST(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'whatsapp-webhook', 100, 60_000);
    const rawBody = await request.text();
    const signatureHeader = request.headers.get('x-hub-signature-256');

    if (!await verifyMetaSignature(rawBody, signatureHeader)) {
      return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 });
    }

    const body = (() => { try { return JSON.parse(rawBody) } catch { return null } })() as {
      object?: string;
      entry?: Array<{
        id?: string;
        changes?: Array<{
          value?: {
            messaging_product?: string;
            statuses?: Array<{ id?: string; status?: string; timestamp?: string }>;
            contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>;
            messages?: Array<{ id?: string; from?: string; type?: string; timestamp?: string; text?: { body?: string } }>;
          };
          field?: string;
        }>;
      }>;
    } | null;

    if (!body || body.object !== 'whatsapp_business_account') {
      return NextResponse.json({ error: 'Invalid webhook payload' }, { status: 400 });
    }

    let supabase: ReturnType<typeof getServiceClient>;
    try {
      supabase = getServiceClient();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Service client unavailable';
      return NextResponse.json({ error: message }, { status: 503 });
    }

    for (const entry of body.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const value = change.value;
        if (!value) continue;

        // Status callbacks (delivered/read/failed) for outbound notifications
        for (const status of value.statuses ?? []) {
          if (!status.id) continue;
          const update: Record<string, unknown> = {
            provider_message_id: status.id,
          };
          if (status.status === 'delivered') {
            update.delivered_at = new Date(Number(status.timestamp ?? Date.now() / 1000) * 1000).toISOString();
            update.status = 'delivered';
          } else if (status.status === 'read') {
            update.delivered_at = new Date(Number(status.timestamp ?? Date.now() / 1000) * 1000).toISOString();
            update.status = 'read';
          } else if (status.status === 'failed') {
            update.status = 'failed';
            update.error_message = 'Provider reported failure';
          }
          await supabase
            .from('notifications')
            .update(update)
            .eq('provider_message_id', status.id)
            .eq('status', 'sent');
        }

        // Inbound messages: find clinic by phone_number_id, upsert conversation + message
        const incoming = value.messages?.[0];
        const contact = value.contacts?.[0];
        if (incoming && contact?.wa_id) {
          const { data: configs } = await supabase
            .from('whatsapp_config')
            .select('clinic_id')
            .eq('is_active', true)
            .limit(20);

          // Resolve clinic from provider payload phone_number_id when present
          const inbound = (value as { metadata?: { phone_number_id?: string } }).metadata;
          let clinicId: string | null = null;
          if (inbound?.phone_number_id) {
            const { data: config } = await supabase
              .from('whatsapp_config')
              .select('clinic_id')
              .eq('phone_number_id', inbound.phone_number_id)
              .eq('is_active', true)
              .single();
            clinicId = config?.clinic_id ?? null;
          }
          if (!clinicId && configs && configs.length === 1) {
            clinicId = configs[0]?.clinic_id ?? null;
          }
          if (!clinicId) continue;

          const waId = contact.wa_id;

          const { data: patients } = await supabase
            .from('patients')
            .select('id, name')
            .eq('clinic_id', clinicId)
            .ilike('phone', `%${waId.slice(-9)}`);

          const patient = patients?.[0];

          let conversation: { id: string } | null = null;

          if (patient) {
            const { data: existingConv } = await supabase
              .from('conversations')
              .select('id')
              .eq('clinic_id', clinicId)
              .eq('patient_id', patient.id)
              .eq('status', 'active')
              .limit(1)
              .maybeSingle();
            conversation = existingConv;

            if (!conversation) {
              const { data: created } = await supabase
                .from('conversations')
                .insert({
                  clinic_id: clinicId,
                  patient_id: patient.id,
                  status: 'active',
                })
                .select()
                .single();
              conversation = created;
            }
          }

          if (conversation) {
            await supabase.from('messages').insert({
              conversation_id: conversation.id,
              patient_sender_id: patient?.id ?? null,
              sender_role: 'receptionist',
              content: incoming.text?.body ?? '[attachment]',
              message_type: incoming.type === 'text' ? 'text' : 'file',
              is_read: false,
            });
          }
        }
      }
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Internal webhook error' }, { status: 500 });
  }
}
