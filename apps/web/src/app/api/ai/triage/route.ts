export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireClinicAccess } from '@/lib/api/utils';
import { assertJsonRequest, assertSameOrigin } from '@/lib/api/security';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { badRequest, forbidden, fromZodError, internalError } from '@/lib/api/errors';
import { analyzeIntakeTriage, AiServiceUnconfiguredError } from '@/lib/ai/triage';
import { writeAuditLog } from '@/lib/audit';
import { enforceQuota, trackUsage, QuotaExceededError } from '@/lib/billing/enforce';

const triageRequestSchema = z
  .object({
    symptoms_or_notes: z.string().trim().min(3, 'Enter at least 3 characters of symptoms or notes').max(1500),
    service_name: z.string().trim().min(1).max(200),
    default_duration_minutes: z.number().int().min(5).max(240).default(30),
    appointment_id: z.string().uuid().optional(),
    locale: z.enum(['en', 'ar']).optional(),
  })
  .strict();

const TRIAGE_ROLES = new Set(['owner', 'manager', 'receptionist', 'doctor', 'nurse']);

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    assertJsonRequest(request);
    rateLimitOrThrow(request, 'ai-triage', 20, 60_000);

    const { clinicId, role } = await requireClinicAccess();
    if (!TRIAGE_ROLES.has(role)) {
      return forbidden('Your role cannot run intake AI triage');
    }

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = triageRequestSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    try {
      await enforceQuota(clinicId, 'ai_credits');
    } catch (quotaError) {
      if (quotaError instanceof QuotaExceededError) {
        return NextResponse.json(
          {
            code: 'QUOTA_EXCEEDED',
            message: 'Monthly AI triage credit limit reached for your plan.',
          },
          { status: 403 },
        );
      }
      throw quotaError;
    }

    const recommendation = await analyzeIntakeTriage({
      symptomsOrNotes: parsed.data.symptoms_or_notes,
      serviceName: parsed.data.service_name,
      defaultDurationMinutes: parsed.data.default_duration_minutes,
      locale: parsed.data.locale,
    });

    await trackUsage(clinicId, 'ai_credits').catch(() => undefined);

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'CREATE',
      entity_type: 'ai_triage_recommendation',
      entity_id: parsed.data.appointment_id ?? clinicId,
      new_values: {
        service_name: parsed.data.service_name,
        urgency: recommendation.urgency,
        suggested_duration_minutes: recommendation.suggested_duration_minutes,
        notes_length: parsed.data.symptoms_or_notes.length,
      },
    });

    return NextResponse.json({ data: recommendation });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    if (error instanceof AiServiceUnconfiguredError) {
      return NextResponse.json(
        { code: 'AI_UNCONFIGURED', message: error.message },
        { status: 503 },
      );
    }
    return internalError('Unable to complete AI triage analysis');
  }
}
