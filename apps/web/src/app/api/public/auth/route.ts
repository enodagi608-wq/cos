import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getServiceClient } from '@/lib/supabase/service';
import { patientSignupSchema, patientLoginSchema } from '@/lib/validators/public-booking';
import { fromZodError, badRequest, conflict, internalError } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { assertJsonRequest, assertSameOrigin, assertHoneypotEmpty } from '@/lib/api/security';

export const runtime = 'nodejs';

/**
 * Creates a Supabase Auth account and links it to an existing patient
 * (matched by email or phone) or creates a new patient in the given clinic.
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

    const serviceClient = getServiceClient();

    const { data: existing } = await serviceClient
      .from('patients')
      .select('id')
      .or(`email.eq.${parsed.data.email.toLowerCase()},phone.eq.${parsed.data.phone}`)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    let linkedPatientId: string;

    if (existing) {
      const { error: linkError } = await serviceClient
        .from('patients')
        .update({ auth_uid: authUserId })
        .eq('id', existing.id);
      if (linkError) return internalError(linkError.message);
      linkedPatientId = existing.id;
    } else if (parsed.data.clinic_slug) {
      const { data: clinic } = await serviceClient
        .from('clinics')
        .select('id')
        .eq('slug', parsed.data.clinic_slug)
        .eq('is_published', true)
        .is('deleted_at', null)
        .maybeSingle();
      if (!clinic) return badRequest('Clinic not found');

      const { data: created, error: createError } = await serviceClient
        .from('patients')
        .insert({
          clinic_id: clinic.id,
          name: `${parsed.data.first_name} ${parsed.data.last_name}`.trim(),
          email: parsed.data.email.toLowerCase(),
          phone: parsed.data.phone,
          auth_uid: authUserId,
          consent_for_treatment: true,
          consent_for_data_processing: true,
          status: 'active',
        })
        .select('id')
        .single();
      if (createError) return internalError(createError.message);
      linkedPatientId = created.id;
    } else {
      // No matching patient and no clinic context — cannot create a standalone patient.
      return badRequest('No existing patient record matches this email or phone.');
    }

    return NextResponse.json(
      { data: { user_id: authUserId, patient_id: linkedPatientId } },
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
