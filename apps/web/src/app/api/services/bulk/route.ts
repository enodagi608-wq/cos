export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { badRequest, forbidden, internalError } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

interface BulkServiceInput {
  name: string;
  duration?: string | number;
  duration_minutes?: number;
  price?: string | number | null;
  category?: string;
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, clinicId, role } = await requireClinicAccess();
    if (!['owner', 'manager'].includes(role)) {
      return forbidden('Only owner or manager can add services in bulk');
    }

    const body = (await request.json().catch(() => null)) as { services?: BulkServiceInput[] } | null;
    if (!body || !Array.isArray(body.services)) {
      return badRequest('services array is required');
    }

    const valid = body.services.filter((s) => typeof s.name === 'string' && s.name.trim().length > 0);
    if (valid.length === 0) {
      return NextResponse.json({ data: [], skipped: true });
    }

    const { data: existingCats } = await supabase
      .from('service_categories')
      .select('id, name')
      .eq('clinic_id', clinicId);
    const catMap = new Map<string, string>(
      (existingCats ?? []).map((c: { id: string; name: string }) => [c.name.toLowerCase(), c.id]),
    );

    const rows = [];
    for (const svc of valid) {
      let categoryId: string | null = null;
      const catName = svc.category?.trim();
      if (catName) {
        const found = catMap.get(catName.toLowerCase());
        if (found) {
          categoryId = found;
        } else {
          const { data: createdCat } = await supabase
            .from('service_categories')
            .insert({ clinic_id: clinicId, name: catName })
            .select('id')
            .maybeSingle();
          if (createdCat?.id) {
            categoryId = createdCat.id;
            catMap.set(catName.toLowerCase(), createdCat.id);
          }
        }
      }

      const rawDuration = Number(svc.duration_minutes ?? svc.duration ?? 30);
      const duration = Number.isFinite(rawDuration) ? Math.min(480, Math.max(5, Math.round(rawDuration))) : 30;
      const parsedPrice = svc.price !== undefined && svc.price !== null && svc.price !== '' ? Number(svc.price) : null;

      rows.push({
        clinic_id: clinicId,
        category_id: categoryId,
        name: svc.name.trim(),
        duration_minutes: duration,
        price: parsedPrice !== null && Number.isFinite(parsedPrice) ? parsedPrice : null,
        active: true,
        is_public: true,
      });
    }

    const { data: inserted, error } = await supabase.from('services').insert(rows).select();
    if (error) return badRequest(error.message);

    await supabase.from('clinics').update({ setup_completion: 80 }).eq('id', clinicId);

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'CREATE',
      entity_type: 'services_bulk',
      entity_id: clinicId,
      new_values: { count: rows.length },
    });

    return NextResponse.json({ data: inserted ?? [] }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
