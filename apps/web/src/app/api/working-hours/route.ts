export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { badRequest, forbidden, internalError } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

const DAY_NAME_TO_NUM: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

interface OnboardingHourInput {
  day?: string;
  day_of_week?: number;
  open_time?: string;
  close_time?: string;
  start_time?: string;
  end_time?: string;
  is_active?: boolean;
}

export async function GET() {
  try {
    const { supabase, clinicId } = await requireClinicAccess();
    const { data, error } = await supabase
      .from('working_hours')
      .select('*')
      .eq('clinic_id', clinicId)
      .order('day_of_week', { ascending: true });

    if (error) return badRequest(error.message);
    return NextResponse.json({ data: data ?? [] });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, clinicId, role } = await requireClinicAccess();
    if (!['owner', 'manager'].includes(role)) {
      return forbidden('Only owner or manager can update clinic working hours');
    }

    const body = (await request.json().catch(() => null)) as { workingHours?: OnboardingHourInput[] } | null;
    if (!body || !Array.isArray(body.workingHours)) {
      return badRequest('workingHours array is required');
    }

    const byDay = new Map<number, { start_time: string; end_time: string; is_active: boolean }>();

    for (const item of body.workingHours) {
      const dayNum =
        typeof item.day_of_week === 'number'
          ? item.day_of_week
          : typeof item.day === 'string'
            ? DAY_NAME_TO_NUM[item.day.toLowerCase()]
            : undefined;
      if (dayNum === undefined || dayNum < 0 || dayNum > 6) continue;

      const startTime = item.start_time ?? item.open_time ?? '09:00';
      const endTime = item.end_time ?? item.close_time ?? '17:00';
      byDay.set(dayNum, {
        start_time: startTime,
        end_time: endTime,
        is_active: item.is_active ?? true,
      });
    }

    const rows = Array.from({ length: 7 }, (_, day_of_week) => {
      const entry = byDay.get(day_of_week);
      return {
        clinic_id: clinicId,
        day_of_week,
        start_time: entry?.start_time ?? '09:00',
        end_time: entry?.end_time ?? '17:00',
        is_active: entry ? entry.is_active : false,
      };
    });

    await supabase.from('working_hours').delete().eq('clinic_id', clinicId);
    const { data: inserted, error } = await supabase
      .from('working_hours')
      .insert(rows)
      .select()
      .order('day_of_week', { ascending: true });

    if (error) return badRequest(error.message);

    // Keep clinic default doctor_working_hours (doctor_id IS NULL) in sync
    await supabase.from('doctor_working_hours').delete().is('doctor_id', null).eq('clinic_id', clinicId);
    await supabase.from('doctor_working_hours').insert(
      rows.map((r) => ({ ...r, doctor_id: null })),
    );

    await supabase
      .from('clinics')
      .update({ setup_completion: 40 })
      .eq('id', clinicId);

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'UPDATE',
      entity_type: 'working_hours',
      entity_id: clinicId,
      new_values: { count: rows.length },
    });

    return NextResponse.json({ data: inserted ?? [] }, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

export const PUT = POST;
