export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { badRequest, forbidden, internalError } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';
import { enforceQuota, trackUsage, QuotaExceededError } from '@/lib/billing/enforce';

interface BulkDoctorInput {
  name: string;
  specialty?: string;
  email?: string;
  phone?: string;
  color?: string;
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, clinicId, user, role } = await requireClinicAccess();
    if (!['owner', 'manager'].includes(role)) {
      return forbidden('Only owner or manager can add doctors in bulk');
    }

    const body = (await request.json().catch(() => null)) as { doctors?: BulkDoctorInput[] } | null;
    if (!body || !Array.isArray(body.doctors)) {
      return badRequest('doctors array is required');
    }

    const valid = body.doctors.filter((d) => typeof d.name === 'string' && d.name.trim().length > 0);
    if (valid.length === 0) {
      return NextResponse.json({ data: [], skipped: true });
    }

    try {
      await enforceQuota(clinicId, 'doctors', valid.length);
    } catch (quotaError) {
      if (quotaError instanceof QuotaExceededError) {
        return NextResponse.json(
          { code: 'QUOTA_EXCEEDED', message: 'Doctor limit reached for your plan.' },
          { status: 403 },
        );
      }
      throw quotaError;
    }

    const { data: existingSpecs } = await supabase.from('specialties').select('id, name');
    const specMap = new Map<string, string>(
      (existingSpecs ?? []).map((s: { id: string; name: string }) => [s.name.toLowerCase(), s.id]),
    );

    const rowsToInsert = [];
    for (const doc of valid) {
      let specialtyId: string | null = null;
      const specName = doc.specialty?.trim();
      if (specName) {
        const existingId = specMap.get(specName.toLowerCase());
        if (existingId) {
          specialtyId = existingId;
        } else {
          const { data: createdSpec } = await supabase
            .from('specialties')
            .insert({ name: specName })
            .select('id')
            .maybeSingle();
          if (createdSpec?.id) {
            specialtyId = createdSpec.id;
            specMap.set(specName.toLowerCase(), createdSpec.id);
          }
        }
      }

      rowsToInsert.push({
        clinic_id: clinicId,
        name: doc.name.trim(),
        email: doc.email?.trim() || null,
        phone: doc.phone?.trim() || null,
        specialty_id: specialtyId,
        color: doc.color ?? '#0E7A8B',
        status: 'active',
        created_by: user.id,
      });
    }

    const { data: inserted, error } = await supabase
      .from('doctors')
      .insert(rowsToInsert)
      .select('*, specialties(name)');

    if (error) return badRequest(error.message);

    await trackUsage(clinicId, 'doctors', rowsToInsert.length);
    await supabase.from('clinics').update({ setup_completion: 60 }).eq('id', clinicId);

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'CREATE',
      entity_type: 'doctors_bulk',
      entity_id: clinicId,
      new_values: { count: rowsToInsert.length },
    });

    return NextResponse.json({ data: inserted ?? [] }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
