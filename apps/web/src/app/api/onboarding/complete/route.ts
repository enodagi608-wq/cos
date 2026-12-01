export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { assertSameOrigin } from '@/lib/api/security';
import { forbidden, internalError } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const { supabase, clinicId, internalUserId, role } = await requireClinicAccess();

    if (role !== 'owner' && role !== 'manager') {
      return forbidden('Only clinic owners or managers can complete onboarding');
    }

    await supabase
      .from('clinics')
      .update({
        registration_status: 'active',
        setup_completion: 100,
      })
      .eq('id', clinicId);

    await supabase
      .from('users')
      .update({ registration_status: 'active' })
      .eq('id', internalUserId);

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'UPDATE',
      entity_type: 'onboarding',
      entity_id: clinicId,
      new_values: { registration_status: 'active', setup_completion: 100 },
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
