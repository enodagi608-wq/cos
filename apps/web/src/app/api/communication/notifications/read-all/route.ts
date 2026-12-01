export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { badRequest } from '@/lib/api/errors';

export async function POST() {
  try {
    const { supabase, clinicId } = await requireClinicAccess();
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('clinic_id', clinicId)
      .eq('is_read', false);

    if (error) return badRequest(error.message);
    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
