export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { assertSameOrigin } from '@/lib/api/security';
import { can, type UserRole } from '@/lib/permissions/roles';
import { whatsappConfigSchema } from '@/lib/validators/template';
import { fromZodError, badRequest, forbidden } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';
import { normalizeSmsDestination } from '@/lib/communication/status-notifications';

function sanitizeWhatsAppRow(data: Record<string, unknown> | null, clinicId: string) {
  if (!data) {
    return {
      clinic_id: clinicId,
      whatsapp_number: null,
      phone_number_id: null,
      business_account_id: null,
      is_active: false,
      auto_notify_whatsapp: true,
      has_api_key: false,
      has_webhook_secret: false,
    };
  }

  const {
    api_key,
    access_token,
    webhook_secret,
    ...safeData
  } = data;

  return {
    ...safeData,
    auto_notify_whatsapp: safeData.auto_notify_whatsapp !== false,
    has_api_key: Boolean(api_key || access_token),
    has_webhook_secret: Boolean(webhook_secret),
  };
}

export async function GET() {
  try {
    const { supabase, clinicId, role } = await requireClinicAccess();

    if (!can(role as UserRole).manage('communication')) {
      return forbidden('Insufficient permission to view WhatsApp settings');
    }

    const { data, error } = await supabase
      .from('whatsapp_config')
      .select('*')
      .eq('clinic_id', clinicId)
      .single();

    if (error && error.code !== 'PGRST116') return badRequest('Unable to load WhatsApp config');

    return NextResponse.json(
      sanitizeWhatsAppRow((data as Record<string, unknown> | null) ?? null, clinicId),
    );
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const { supabase, clinicId, role } = await requireClinicAccess();

    if (!can(role as UserRole).manage('communication')) {
      return forbidden('Insufficient permission to update WhatsApp settings');
    }

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    // Normalize empty strings to undefined/null before Zod validation so updating
    // whatsapp_number or is_active never overwrites or fails on blank token fields.
    const normalizedInput = { ...(body as Record<string, unknown>) };
    for (const key of ['whatsapp_number', 'phone_number_id', 'business_account_id', 'api_key', 'webhook_secret']) {
      if (typeof normalizedInput[key] === 'string' && normalizedInput[key].trim() === '') {
        normalizedInput[key] = key === 'api_key' || key === 'webhook_secret' ? undefined : null;
      }
    }

    const parsed = whatsappConfigSchema.safeParse(normalizedInput);
    if (!parsed.success) return fromZodError(parsed.error);

    const normalizedWhatsappNumber = parsed.data.whatsapp_number
      ? normalizeSmsDestination(parsed.data.whatsapp_number)
      : null;
    if (parsed.data.whatsapp_number && (!normalizedWhatsappNumber || normalizedWhatsappNumber.replace(/[^\d]/g, '').length < 7)) {
      return badRequest('Enter a valid WhatsApp phone number with country code (e.g. +961 3 123 456)');
    }

    const updates: Record<string, unknown> = {
      whatsapp_number: normalizedWhatsappNumber,
      phone_number_id: parsed.data.phone_number_id ?? null,
      business_account_id: parsed.data.business_account_id ?? null,
      is_active: parsed.data.is_active,
      auto_notify_whatsapp: parsed.data.auto_notify_whatsapp,
      updated_at: new Date().toISOString(),
    };

    if (typeof parsed.data.api_key === 'string' && parsed.data.api_key.trim().length > 0) {
      updates.api_key = parsed.data.api_key.trim();
    }
    if (typeof parsed.data.webhook_secret === 'string' && parsed.data.webhook_secret.trim().length > 0) {
      updates.webhook_secret = parsed.data.webhook_secret.trim();
    }

    const { data: existing } = await supabase
      .from('whatsapp_config')
      .select('id')
      .eq('clinic_id', clinicId)
      .maybeSingle();

    let result: { data: unknown; error: unknown };
    if (existing) {
      result = await supabase.from('whatsapp_config').update(updates).eq('id', existing.id).select().single();
    } else {
      result = await supabase.from('whatsapp_config').insert({ clinic_id: clinicId, ...updates }).select().single();
    }

    if (result.error) {
      return badRequest('Unable to update WhatsApp configuration');
    }

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'UPDATE',
      entity_type: 'whatsapp_config',
      entity_id: clinicId,
      new_values: {
        is_active: parsed.data.is_active,
        auto_notify_whatsapp: parsed.data.auto_notify_whatsapp,
        has_whatsapp_number: Boolean(normalizedWhatsappNumber),
        has_phone_number_id: Boolean(parsed.data.phone_number_id),
      },
    });

    const saved = (result.data ?? null) as Record<string, unknown> | null;
    return NextResponse.json(sanitizeWhatsAppRow(saved, clinicId));
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
