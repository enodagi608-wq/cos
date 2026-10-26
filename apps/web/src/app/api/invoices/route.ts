export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { internalError } from '@/lib/api/errors';
import { can } from '@/lib/permissions/roles';

export async function GET(request: NextRequest) {
  try {
    const { clinicId, role } = await requireClinicAccess();
    if (!can(role).view('subscription')) {
      return NextResponse.json({ code: 'FORBIDDEN', message: 'No access to invoices' }, { status: 403 });
    }

    const { supabase } = await requireClinicAccess(clinicId);
    const url = new URL(request.url);
    const page = Math.max(1, Number(url.searchParams.get('page') ?? '1'));
    const pageSize = Math.min(50, Math.max(1, Number(url.searchParams.get('page_size') ?? '20')));
    const status = url.searchParams.get('status');

    let query = supabase
      .from('invoices')
      .select('*', { count: 'exact' })
      .eq('clinic_id', clinicId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);

    if (status && ['draft', 'pending', 'paid', 'failed', 'void', 'refunded'].includes(status)) {
      query = query.eq('status', status);
    }

    const { data, count, error } = await query;
    if (error) throw error;

    return NextResponse.json({ data, total: count ?? 0, page, page_size: pageSize });
  } catch (error) {
    if (error instanceof NextResponse) return error;
    console.error('Invoices GET failed:', error);
    return internalError();
  }
}
