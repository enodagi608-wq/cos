import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess, parseBody } from '@/lib/api/utils';
import { serviceCategorySchema, serviceCategoryUpdateSchema } from '@/lib/validators/service';
import { fromZodError } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

export async function GET(
  _request: NextRequest,
) {
  const { supabase, role } = await requireClinicAccess();

  const { data: categories, error } = await supabase
    .from('service_categories')
    .select('*')
    .eq('clinic_id', role === 'super_admin' ? undefined : (await requireClinicAccess()).clinicId)
    .is('deleted_at', null)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: error.message }, { status: 500 });
  }

  return NextResponse.json(categories);
}

export async function POST(request: NextRequest) {
  const { supabase, clinicId } = await requireClinicAccess();

  const body = await parseBody<Record<string, unknown>>(request);
  const parsed = serviceCategorySchema.safeParse(body);

  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  const { data: category, error } = await supabase
    .from('service_categories')
    .insert({ ...parsed.data, clinic_id: clinicId })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: error.message }, { status: 500 });
  }

  await writeAuditLog({
    clinic_id: clinicId,
    action: 'CREATE',
    entity_type: 'service_category',
    entity_id: category.id,
    new_values: parsed.data as Record<string, unknown>,
  });

  return NextResponse.json(category, { status: 201 });
}

export async function PUT(request: NextRequest) {
  const { supabase, clinicId } = await requireClinicAccess();

  const body = await parseBody<Record<string, unknown>>(request);
  const { id, ...updateData } = body;
  const parsed = serviceCategoryUpdateSchema.safeParse(updateData);

  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  if (!id || typeof id !== 'string') {
    return NextResponse.json({ code: 'BAD_REQUEST', message: 'Category ID is required' }, { status: 400 });
  }

  const { data: oldCategory } = await supabase
    .from('service_categories')
    .select('*')
    .eq('id', id)
    .eq('clinic_id', clinicId)
    .single();

  if (!oldCategory) {
    return NextResponse.json({ code: 'NOT_FOUND', message: 'Category not found' }, { status: 404 });
  }

  const { data: updatedCategory, error } = await supabase
    .from('service_categories')
    .update(parsed.data)
    .eq('id', id)
    .eq('clinic_id', clinicId)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: error.message }, { status: 500 });
  }

  await writeAuditLog({
    clinic_id: clinicId,
    action: 'UPDATE',
    entity_type: 'service_category',
    entity_id: id,
    old_values: oldCategory,
    new_values: parsed.data as Record<string, unknown>,
  });

  return NextResponse.json(updatedCategory);
}
