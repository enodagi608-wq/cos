import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getServiceClient } from '@/lib/supabase/service';
import { patientSignupSchema, patientLoginSchema } from '@/lib/validators/public-booking';
import { fromZodError, badRequest, conflict, internalError } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { assertJsonRequest, assertSameOrigin, assertHoneypotEmpty } from '@/lib/api/security';

export const runtime = 'nodejs';

/**
 * Creates a Supabase Auth account and a new patient record in the given clinic.
 * Linking to an existing patient requires a separate verified-identity flow.
 */
export async function POST(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'patient-signup', 5, 60_000);
    assertJsonRequest(request);
    assertSameOrigin(request);

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');
    assertHoneypotEmpty(body as Record<string, unknown>);

    const parsed = patientSignupSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const clinicSlug = parsed.data.clinic_slug;
    if (!clinicSlug) {
      return badRequest('A clinic is required to create a patient account.');
    }

    const serviceClient = getServiceClient();
    const { data: clinic, error: clinicError } = await serviceClient
      .from('clinics')
      .select('id')
      .eq('slug', clinicSlug)
      .eq('is_published', true)
      .is('deleted_at', null)
      .maybeSingle();
    if (clinicError) return internalError(clinicError.message);
    if (!clinic) return badRequest('Clinic not found');

    const supabase = await createServerSupabaseClient();

    const { data: signUp, error: signUpError } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: { data: { role: 'patient' } },
    });

    if (signUpError) {
      if (signUpError.message.includes('already registered')) {
        return conflict('An account with this email already exists. Please sign in.');
      }
      return badRequest(signUpError.message);
    }

    const authUserId = signUp.user?.id;
    if (!authUserId) return internalError('Sign up did not return a user');

    if (!parsed.data.consent_for_treatment || !parsed.data.consent_for_data_processing) {
      return badRequest('Both treatment and data-processing consent are required.');
    }

    const { data: created, error: createError } = await serviceClient
      .from('patients')
      .insert({
        clinic_id: clinic.id,
        first_name: parsed.data.first_name,
        last_name: parsed.data.last_name,
        name: `${parsed.data.first_name} ${parsed.data.last_name}`.trim(),
        email: parsed.data.email.toLowerCase(),
        phone: parsed.data.phone,
        auth_uid: authUserId,
        consent_for_treatment: parsed.data.consent_for_treatment,
        consent_for_data_processing: parsed.data.consent_for_data_processing,
        status: 'active',
      })
      .select('id')
      .single();
    if (createError) return internalError(createError.message);
    return NextResponse.json(
      { data: { user_id: authUserId, patient_id: created.id } },
      { status: 201 },
    );
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

export async function PUT(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'patient-login', 10, 60_000);
    assertJsonRequest(request);
    assertSameOrigin(request);

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = patientLoginSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const supabase = await createServerSupabaseClient();

    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    if (error) {
      return NextResponse.json(
        { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' },
        { status: 401 },
      );
    }

    const { data: patient } = await supabase
      .from('patients')
      .select('id, name, email, phone')
      .eq('auth_uid', data.user.id)
      .is('deleted_at', null)
      .maybeSingle();

    return NextResponse.json({
      data: {
        user_id: data.user.id,
        patient: patient ?? null,
      },
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
