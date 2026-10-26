import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/auth';

export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ grantId: string; patientId: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const { supabase, role } = await requireAdmin();
    if (role !== 'support') {
      return NextResponse.json(
        { code: 'FORBIDDEN', message: 'Support case access requires an active support identity' },
        { status: 403 },
      );
    }
    const { grantId, patientId } = await params;
    const { data, error } = await supabase.rpc('read_support_patient_case', {
      p_grant_id: grantId,
      p_patient_id: patientId,
    });

    if (error || !data) {
      return NextResponse.json(
        { code: 'SUPPORT_ACCESS_DENIED', message: 'Support access is not active for this record' },
        { status: 403 },
      );
    }

    return NextResponse.json({ data }, { headers: { 'Cache-Control': 'no-store, private' } });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
