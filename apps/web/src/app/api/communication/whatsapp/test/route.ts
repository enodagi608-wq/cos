export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { MetaWhatsAppProvider } from '@cos/communication';
import { requireClinicAccess } from '@/lib/api/utils';
import { assertSameOrigin } from '@/lib/api/security';
import { badRequest, forbidden, fromZodError } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { can, type UserRole } from '@/lib/permissions/roles';
import { enforceQuota, trackUsage, QuotaExceededError } from '@/lib/billing/enforce';
import { writeAuditLog } from '@/lib/audit';
import {
  maskPhoneNumber,
  resolveClinicOwnerSmsDestination,
} from '@/lib/communication/sms-test';
import { normalizeSmsDestination } from '@/lib/communication/status-notifications';

const testWhatsappRequestSchema = z.object({}).strict();

function canManageCommunication(role: string | null | undefined): boolean {
  if (!role) return false;
  return can(role as UserRole).manage('communication');
}

interface ClinicWaRow {
  is_active?: boolean | null;
  auto_notify_whatsapp?: boolean | null;
  whatsapp_number?: string | null;
  phone_number_id?: string | null;
  api_key?: string | null;
}

function resolveMetaCredentials(waConfig: ClinicWaRow | null) {
  const accessToken = waConfig?.api_key?.trim() || process.env.META_WHATSAPP_ACCESS_TOKEN?.trim() || '';
  const phoneNumberId = waConfig?.phone_number_id?.trim() || process.env.META_WHATSAPP_PHONE_NUMBER_ID?.trim() || '';
  return {
    accessToken,
    phoneNumberId,
    configured: Boolean(accessToken && phoneNumberId),
  };
}

export async function GET() {
  try {
    const { supabase, clinicId, role } = await requireClinicAccess();
    if (!canManageCommunication(role)) {
      return forbidden('Insufficient permissions to view WhatsApp test status');
    }

    const [{ data: waRow }, ownerInfo] = await Promise.all([
      supabase
        .from('whatsapp_config')
        .select('is_active, auto_notify_whatsapp, whatsapp_number, phone_number_id, api_key')
        .eq('clinic_id', clinicId)
        .maybeSingle(),
      resolveClinicOwnerSmsDestination(supabase, clinicId),
    ]);

    const waConfig = (waRow as ClinicWaRow | null) ?? null;
    const creds = resolveMetaCredentials(waConfig);
    const normalizedWaNumber = waConfig?.whatsapp_number
      ? normalizeSmsDestination(waConfig.whatsapp_number)
      : null;

    const recipientPhone = ownerInfo.destination ?? normalizedWaNumber ?? null;
    const recipientSource = ownerInfo.destination ? ownerInfo.source : normalizedWaNumber ? 'whatsapp' : null;

    return NextResponse.json({
      isActive: waConfig?.is_active === true,
      autoNotifyWhatsapp: waConfig?.auto_notify_whatsapp !== false,
      whatsappNumberConfigured: Boolean(normalizedWaNumber),
      whatsappNumberMasked: maskPhoneNumber(normalizedWaNumber),
      credentialsConfigured: creds.configured,
      recipientConfigured: Boolean(recipientPhone),
      recipientPhoneMasked: maskPhoneNumber(recipientPhone),
      recipientSource,
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    rateLimitOrThrow(request, 'communication-whatsapp-test', 5, 60_000);

    const { supabase, clinicId, role, internalUserId } = await requireClinicAccess();
    if (!canManageCommunication(role)) {
      return forbidden('Insufficient permissions to send test WhatsApp message');
    }

    const rawText = await request.text().catch(() => '');
    if (rawText.trim().length > 0) {
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawText);
      } catch {
        return badRequest('Invalid JSON body');
      }
      const parsed = testWhatsappRequestSchema.safeParse(parsedJson);
      if (!parsed.success) return fromZodError(parsed.error);
    }

    const [{ data: waRow }, ownerInfo] = await Promise.all([
      supabase
        .from('whatsapp_config')
        .select('is_active, auto_notify_whatsapp, whatsapp_number, phone_number_id, api_key')
        .eq('clinic_id', clinicId)
        .maybeSingle(),
      resolveClinicOwnerSmsDestination(supabase, clinicId),
    ]);

    const waConfig = (waRow as ClinicWaRow | null) ?? null;
    if (!waConfig || waConfig.is_active !== true) {
      return NextResponse.json(
        {
          code: 'WHATSAPP_INACTIVE',
          message: 'Activate WhatsApp Business and save your configuration before testing.',
        },
        { status: 422 },
      );
    }

    const creds = resolveMetaCredentials(waConfig);
    if (!creds.configured) {
      return NextResponse.json(
        {
          code: 'PROVIDER_NOT_CONFIGURED',
          message: 'WhatsApp Phone Number ID and Access Token are required to send live WhatsApp messages.',
        },
        { status: 422 },
      );
    }

    const normalizedWaNumber = waConfig.whatsapp_number
      ? normalizeSmsDestination(waConfig.whatsapp_number)
      : null;
    const destination = ownerInfo.destination ?? normalizedWaNumber;
    const recipientSource = ownerInfo.destination ? ownerInfo.source : normalizedWaNumber ? 'whatsapp' : null;

    if (!destination || !recipientSource) {
      return NextResponse.json(
        {
          code: 'MISSING_RECIPIENT_PHONE',
          message: 'Add a clinic WhatsApp number or clinic owner phone number before testing.',
        },
        { status: 400 },
      );
    }

    try {
      await enforceQuota(clinicId, 'whatsapp_messages');
    } catch (quotaError) {
      if (quotaError instanceof QuotaExceededError) {
        return NextResponse.json(
          { code: 'QUOTA_EXCEEDED', message: 'Monthly WhatsApp limit reached for your plan.' },
          { status: 403 },
        );
      }
      // Do not block connectivity checks if subscription quota metadata is unavailable.
    }

    const provider = new MetaWhatsAppProvider({
      accessToken: creds.accessToken,
      phoneNumberId: creds.phoneNumberId,
    });

    const title = 'Test WhatsApp Message';
    const body = `[${ownerInfo.clinicName}] Test WhatsApp: Your clinic WhatsApp notifications are active and connected.`;
    const result = await provider.sendText({ to: destination, subject: title, body });

    const recipientMasked = maskPhoneNumber(destination);
    const nowIso = new Date().toISOString();

    const { data: notification } = await supabase
      .from('notifications')
      .insert({
        clinic_id: clinicId,
        user_id: ownerInfo.ownerUserId ?? internalUserId ?? null,
        channel: 'whatsapp',
        title,
        body,
        status: result.success ? 'sent' : 'failed',
        provider: 'meta',
        provider_message_id: result.providerMessageId ?? null,
        sent_at: result.success ? nowIso : null,
        error_message: result.success ? null : (result.error ?? 'WhatsApp delivery failed'),
        is_read: true,
      })
      .select('id')
      .maybeSingle();

    if (result.success) {
      await trackUsage(clinicId, 'whatsapp_messages').catch(() => undefined);
    }

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'CREATE',
      entity_type: 'notification',
      entity_id: (notification as { id?: string } | null)?.id ?? clinicId,
      new_values: {
        type: 'whatsapp_test',
        channel: 'whatsapp',
        provider: 'meta',
        recipient_source: recipientSource,
        to_masked: recipientMasked,
        status: result.success ? 'sent' : 'failed',
      },
    }).catch(() => undefined);

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          code: 'WHATSAPP_DELIVERY_FAILED',
          message: result.error ?? 'Failed to send test WhatsApp message.',
          provider: 'meta',
          recipientMasked,
          recipientSource,
        },
        { status: 422 },
      );
    }

    return NextResponse.json({
      success: true,
      provider: 'meta',
      providerMessageId: result.providerMessageId ?? null,
      recipientMasked,
      recipientSource,
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
