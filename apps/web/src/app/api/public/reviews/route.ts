import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { publicReviewSchema } from '@/lib/validators/public-booking';
import { fromZodError, badRequest, notFound, internalError, forbidden } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { assertJsonRequest, assertSameOrigin } from '@/lib/api/security';

export const runtime = 'nodejs';

const REVIEWS_ENABLED = process.env.NEXT_PUBLIC_REVIEWS_ENABLED === 'true';

/**
 * GET: approved reviews for a clinic (optionally filtered by doctor).
 * Public read — RLS limits to approved rows.
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const url = new URL(request.url);
    const clinicId = url.searchParams.get('clinic_id');
    const doctorId = url.searchParams.get('doctor_id');

    if (!clinicId) return badRequest('clinic_id is required');

    let query = supabase
      .from('reviews')
      .select('id, rating, comment, created_at, patients (name)')
      .eq('clinic_id', clinicId)
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(50);

    if (doctorId) query = query.eq('doctor_id', doctorId);

    const { data, error } = await query;
    if (error) return internalError(error.message);

    return NextResponse.json({
      data: (data ?? []).map(r => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        created_at: r.created_at,
        reviewer: r.patients ? { name: (r.patients as unknown as { name?: string }).name ?? 'Verified patient' } : null,
      })),
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

/**
 * POST: submit a review. Requires a logged-in patient whose appointment is completed.
 * The DB trigger enforces eligibility; RLS limits insert to the owning patient.
 */
export async function POST(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'public-review', 5, 60_000);
    assertJsonRequest(request);
    assertSameOrigin(request);

    if (!REVIEWS_ENABLED) return notFound('Reviews are not enabled');

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = publicReviewSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return forbidden('You must be signed in to review');

    const { data: patient } = await supabase
      .from('patients')
      .select('id, clinic_id')
      .eq('auth_uid', user.id)
      .is('deleted_at', null)
      .maybeSingle();

    if (!patient) return forbidden('No patient account linked to this user');

    const { data: clinic } = await supabase
      .from('clinics')
      .select('id')
      .eq('slug', parsed.data.clinic_slug)
      .eq('is_published', true)
      .is('deleted_at', null)
      .maybeSingle();

    if (!clinic) return notFound('Clinic not found');

    const { data: appointment } = await supabase
      .from('appointments')
      .select('id, status, clinic_id, patient_id')
      .eq('id', parsed.data.appointment_id)
      .is('deleted_at', null)
      .maybeSingle();

    if (!appointment) return notFound('Appointment not found');
    if (appointment.status !== 'completed') return badRequest('Only completed appointments can be reviewed');

    const { data: review, error } = await supabase
      .from('reviews')
      .insert({
        clinic_id: clinic.id,
        doctor_id: (appointment as unknown as { doctor_id?: string }).doctor_id ?? null,
        patient_id: patient.id,
        appointment_id: parsed.data.appointment_id,
        rating: parsed.data.rating,
        comment: parsed.data.comment || null,
        status: 'pending',
      })
      .select('id, rating, status')
      .single();

    if (error) {
      if (error.code === '23505') return badRequest('You have already reviewed this appointment');
      return internalError(error.message);
    }

    return NextResponse.json({ data: { id: review.id, rating: review.rating, status: review.status } }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
