import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';

export async function GET(request: NextRequest) {
  const { supabase, clinicId } = await requireClinicAccess();

  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q');

  if (!q || q.length < 2) {
    return NextResponse.json({ data: [] });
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
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: error.message }, { status: 500 });
  }

  return NextResponse.json({ data: data ?? [] });
}
