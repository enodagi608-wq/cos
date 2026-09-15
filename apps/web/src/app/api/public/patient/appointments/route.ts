import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { unauthorized, internalError } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'patient-appointments', 60, 60_000);

    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return unauthorized('Not signed in');

    const url = new URL(request.url);
    const scope = url.searchParams.get('scope') ?? 'upcoming';

    const { data: patient } = await supabase
      .from('patients')
      .select('id')
      .eq('auth_uid', user.id)
      .is('deleted_at', null)
      .maybeSingle();

    if (!patient) return unauthorized('No patient account linked');

    const now = new Date().toISOString();

    const query = supabase
      .from('appointments')
      .select(`
        id, appointment_number, status, start_time, end_time, timezone, source, notes,
        doctors (id, name, photo_url),
        services (id, name, name_ar, duration_minutes, price),
        clinics!appointments_clinic_id_fkey (id, slug, name, address, city, phone, logo_url)
      `)
      .eq('patient_id', patient.id)
      .is('deleted_at', null)
      .order('start_time', { ascending: true });

    if (scope === 'upcoming') {
      query.gte('start_time', now).in('status', ['pending', 'confirmed']);
    } else {
      query.lt('start_time', now).in('status', ['cancelled', 'completed', 'no_show']);
    }

    const { data, error } = await query.limit(100);

    if (error) return internalError(error.message);

    return NextResponse.json({ data: data ?? [] });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
