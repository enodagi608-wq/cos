export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireClinicAccess } from '@/lib/api/utils';
import { assertSameOrigin } from '@/lib/api/security';
import { badRequest, forbidden, fromZodError } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { can, type UserRole } from '@/lib/permissions/roles';
import { enforceQuota, trackUsage, QuotaExceededError } from '@/lib/billing/enforce';
import { writeAuditLog } from '@/lib/audit';
import {
  getSmsTestStatus,
  getTwilioConfigFromEnv,
  maskPhoneNumber,
  resolveClinicOwnerSmsDestination,
  sendTwilioTestSms,
} from '@/lib/communication/sms-test';

const testSmsRequestSchema = z.object({}).strict();

function canManageCommunication(role: string | null | undefined): boolean {
  if (!role) return false;
  return can(role as UserRole).manage('communication');
}

export async function GET() {
  try {
    const { supabase, clinicId, role } = await requireClinicAccess();
    if (!canManageCommunication(role)) {
      return forbidden('Insufficient permissions to view SMS test status');
    }

    const status = await getSmsTestStatus(supabase, clinicId);
    return NextResponse.json(status);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    rateLimitOrThrow(request, 'communication-sms-test', 5, 60_000);

    const { supabase, clinicId, role, internalUserId } = await requireClinicAccess();
    if (!canManageCommunication(role)) {
      return forbidden('Insufficient permissions to send test SMS');
    }

    const rawText = await request.text().catch(() => '');
    if (rawText.trim().length > 0) {
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawText);
      } catch {
        return badRequest('Invalid JSON body');
      }
      const parsed = testSmsRequestSchema.safeParse(parsedJson);
      if (!parsed.success) return fromZodError(parsed.error);
    }

    const twilioConfig = getTwilioConfigFromEnv();
    if (!twilioConfig) {
      return NextResponse.json(
        {
          code: 'PROVIDER_NOT_CONFIGURED',
          message: 'Twilio SMS credentials are not configured on the server.',
        },
        { status: 422 },
      );
    }

    const ownerInfo = await resolveClinicOwnerSmsDestination(supabase, clinicId);
    if (!ownerInfo.destination || !ownerInfo.source) {
      return NextResponse.json(
        {
          code: 'MISSING_OWNER_PHONE',
          message: 'No phone number is configured for the clinic owner or clinic.',
        },
        { status: 400 },
      );
    }

    try {
      await enforceQuota(clinicId, 'sms_messages');
    } catch (quotaError) {
      if (quotaError instanceof QuotaExceededError) {
        return NextResponse.json(
          { code: 'QUOTA_EXCEEDED', message: 'Monthly SMS limit reached for your plan.' },
          { status: 403 },
        );
      }
      // Do not block connectivity checks if subscription quota metadata is unavailable.
    }

    const { title, body, result } = await sendTwilioTestSms(
      twilioConfig,
      ownerInfo.destination,
      ownerInfo.clinicName,
    );

    const recipientMasked = maskPhoneNumber(ownerInfo.destination);
    const nowIso = new Date().toISOString();

    const { data: notification } = await supabase
      .from('notifications')
      .insert({
        clinic_id: clinicId,
        user_id: ownerInfo.ownerUserId ?? internalUserId ?? null,
        channel: 'sms',
        title,
        body,
        status: result.success ? 'sent' : 'failed',
        provider: 'twilio',
        provider_message_id: result.providerMessageId ?? null,
        sent_at: result.success ? nowIso : null,
        error_message: result.success ? null : (result.error ?? 'Twilio delivery failed'),
        is_read: true,
      })
      .select('id')
      .maybeSingle();

    if (result.success) {
      await trackUsage(clinicId, 'sms_messages').catch(() => undefined);
    }

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'CREATE',
      entity_type: 'notification',
      entity_id: (notification as { id?: string } | null)?.id ?? clinicId,
      new_values: {
        type: 'sms_test',
        channel: 'sms',
        provider: 'twilio',
        recipient_source: ownerInfo.source,
        to_masked: recipientMasked,
        status: result.success ? 'sent' : 'failed',
      },
    }).catch(() => undefined);

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          code: 'SMS_DELIVERY_FAILED',
          message: result.error ?? 'Failed to send test SMS via Twilio.',
          provider: 'twilio',
          recipientMasked,
          recipientSource: ownerInfo.source,
        },
        { status: 422 },
      );
    }

    return NextResponse.json({
      success: true,
      provider: 'twilio',
      providerMessageId: result.providerMessageId ?? null,
      recipientMasked,
      recipientSource: ownerInfo.source,
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
