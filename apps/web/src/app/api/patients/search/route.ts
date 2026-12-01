export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { sanitizePostgrestTerm } from '@/lib/api/security';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';

export async function GET(request: NextRequest) {
  rateLimitOrThrow(request, 'patients-search', 60, 60_000);
  const { supabase, clinicId, role } = await requireClinicAccess();

  const { searchParams } = new URL(request.url);
  const q = sanitizePostgrestTerm(searchParams.get('q'));

  if (!q || q.length < 2) {
    return NextResponse.json({ data: [] });
  }

  if (role === 'receptionist') {
    const { data, error } = await supabase.rpc('list_reception_patient_directory', {
      p_clinic_id: clinicId,
      p_search: q,
      p_status: 'active',
      p_offset: 0,
      p_limit: 10,
      p_patient_ids: null,
    });
    if (error || !data) {
      return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to search patient directory' }, { status: 500 });
    }
    return NextResponse.json({ data: data.data ?? [] });
  }

  const { data, error } = await supabase
    .from('patients')
    .select('id, name, phone, gender, birth_date')
    .eq('clinic_id', clinicId)
    .is('deleted_at', null)
    .or(`name.ilike.%${q}%,phone.ilike.%${q}%,national_id.ilike.%${q}%`)
    .limit(10)
    .order('name');

  if (error) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to search patients' }, { status: 500 });
  }

  return NextResponse.json({ data: data ?? [] });
}
