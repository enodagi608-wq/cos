export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { notFound, internalError, badRequest } from '@/lib/api/errors';

export const revalidate = 60;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await params;
    const supabase = await createServerSupabaseClient();
    const url = new URL(request.url);
    const specialtyId = url.searchParams.get('specialty_id');

    const { data: clinic, error: clinicError } = await supabase
      .from('clinics')
      .select('id')
      .eq('slug', slug)
      .eq('is_published', true)
      .is('deleted_at', null)
      .maybeSingle();

    if (clinicError) return internalError(clinicError.message);
    if (!clinic) return notFound('Clinic not found');

    let query = supabase
      .from('doctors')
      .select(`
        id, name, photo_url, bio, years_experience, languages, color,
        specialties (id, name, name_ar)
      `)
      .eq('clinic_id', clinic.id)
      .eq('is_public', true)
      .eq('status', 'active')
      .is('deleted_at', null);

    if (specialtyId && specialtyId.length > 0) {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(specialtyId)) {
        return badRequest('Invalid specialty_id');
      }
      query = query.eq('specialty_id', specialtyId);
    }

    const { data: doctors, error } = await query.order('name');

    if (error) return internalError(error.message);

    return NextResponse.json({
      data: (doctors ?? []).map(d => ({
        id: d.id,
        name: d.name,
        photo_url: d.photo_url,
        bio: d.bio,
        years_experience: d.years_experience,
        languages: d.languages ?? [],
        color: d.color,
        specialty: d.specialties ?? null,
      })),
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
