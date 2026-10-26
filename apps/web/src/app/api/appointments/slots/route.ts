export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { slotQuerySchema } from '@/lib/validators/appointment';
import { fromZodError } from '@/lib/api/errors';
import { generateSlots } from '@/lib/scheduling/slots';

export async function GET(request: NextRequest) {
  try {
    const { clinicId } = await requireClinicAccess();

    const url = new URL(request.url);
    const params = slotQuerySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!params.success) return fromZodError(params.error);

    const { doctor_id, date } = params.data;

    const slots = await generateSlots({
      doctorId: doctor_id,
      date,
      clinicId,
    });

    return NextResponse.json({ data: slots, date, doctor_id });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
