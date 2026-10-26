import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/api/utils';
import { badRequest, internalError } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'clinic-create', 5, 60_000);
    
    // Auth check using standard helpers
    const { supabase } = await requireAuth();

    const body = await request.json().catch(() => null);
    if (!body || !body.name) {
      return badRequest('Clinic name is required');
    }

    // Call the secure RPC
    const { data: clinicId, error } = await supabase.rpc('create_clinic_for_current_user', {
      p_name: body.name,
      p_address: body.address || null,
      p_phone: body.phone || null
    });

    if (error) {
      return badRequest(error.message);
    }

    return NextResponse.json({ data: { clinic_id: clinicId } }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
