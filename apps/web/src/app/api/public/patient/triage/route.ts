export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getServiceClient } from '@/lib/supabase/service';
import { badRequest, fromZodError, internalError, unauthorized } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { assertJsonRequest, assertSameOrigin } from '@/lib/api/security';
import { analyzeIntakeTriage, AiServiceUnconfiguredError } from '@/lib/ai/triage';
import { enforceQuota, trackUsage, QuotaExceededError } from '@/lib/billing/enforce';

const patientTriageSchema = z
  .object({
    symptoms: z.string().trim().min(3, 'Describe your symptoms in at least 3 characters').max(1500),
    service_id: z.string().uuid().optional(),
    service_name: z.string().trim().min(1, 'Select a service').max(200),
    clinic_slug: z.string().trim().min(1).max(120).optional(),
    default_duration_minutes: z.number().int().min(5).max(240).default(30),
    locale: z.enum(['en', 'ar']).optional(),
  })
  .strict();

export async function POST(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'patient-ai-triage', 15, 60_000);
    assertSameOrigin(request);
    assertJsonRequest(request);

    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return unauthorized('Sign in required for AI triage');

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = patientTriageSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const serviceClient = getServiceClient();
    const { data: linkedPatient } = await serviceClient
      .from('patients')
      .select('id, clinic_id')
      .eq('auth_uid', user.id)
      .is('deleted_at', null)
      .limit(1)
      .maybeSingle();

    if (!linkedPatient) {
      return unauthorized('No linked patient account found');
    }

    let resolvedServiceName = parsed.data.service_name;
    let resolvedDuration = parsed.data.default_duration_minutes;
    let resolvedClinicId: string | null = null;

    if (parsed.data.clinic_slug && parsed.data.service_id) {
      const { data: clinicRow } = await serviceClient
        .from('clinics')
        .select('id')
        .eq('slug', parsed.data.clinic_slug)
        .eq('is_published', true)
        .is('deleted_at', null)
        .maybeSingle();

      if (clinicRow?.id) {
        resolvedClinicId = String(clinicRow.id);
        const { data: svcRow } = await serviceClient
          .from('services')
          .select('name, duration_minutes')
          .eq('id', parsed.data.service_id)
          .eq('clinic_id', resolvedClinicId)
          .eq('active', true)
          .is('deleted_at', null)
          .maybeSingle();

        if (svcRow) {
          resolvedServiceName = String(svcRow.name);
          if (typeof svcRow.duration_minutes === 'number' && svcRow.duration_minutes > 0) {
            resolvedDuration = svcRow.duration_minutes;
          }
        }
      }
    }

    if (resolvedClinicId) {
      try {
        await enforceQuota(resolvedClinicId, 'ai_credits');
      } catch (quotaError) {
        if (quotaError instanceof QuotaExceededError) {
          return NextResponse.json(
            {
              code: 'QUOTA_EXCEEDED',
              message: 'This clinic has reached its monthly AI triage limit.',
            },
            { status: 403 },
          );
        }
        throw quotaError;
      }
    }

    const recommendation = await analyzeIntakeTriage({
      symptomsOrNotes: parsed.data.symptoms,
      serviceName: resolvedServiceName,
      defaultDurationMinutes: resolvedDuration,
      locale: parsed.data.locale,
    });

    if (resolvedClinicId) {
      await trackUsage(resolvedClinicId, 'ai_credits').catch(() => undefined);
    }

    return NextResponse.json(
      { data: recommendation },
      { headers: { 'Cache-Control': 'no-store, private' } },
    );
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    if (error instanceof AiServiceUnconfiguredError) {
      return NextResponse.json(
        { code: 'AI_UNCONFIGURED', message: error.message },
        { status: 503 },
      );
    }
    return internalError('Unable to complete AI triage assessment');
  }
}
