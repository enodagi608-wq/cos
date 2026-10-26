export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { writeAuditLog } from '@/lib/audit';

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ categoryId: string }> },
) {
  const { categoryId } = await params;
  const { supabase, clinicId } = await requireClinicAccess();

  const { data: oldCategory } = await supabase
    .from('service_categories')
    .select('*')
    .eq('id', categoryId)
    .eq('clinic_id', clinicId)
    .is('deleted_at', null)
    .single();

  if (!oldCategory) {
    return NextResponse.json({ code: 'NOT_FOUND', message: 'Category not found' }, { status: 404 });
  }

  const { error } = await supabase
    .from('service_categories')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', categoryId)
    .eq('clinic_id', clinicId);

  if (error) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: error.message }, { status: 500 });
  }

  await writeAuditLog({
    clinic_id: clinicId,
    action: 'DELETE',
    entity_type: 'service_category',
    entity_id: categoryId,
    old_values: oldCategory,
  });

  return NextResponse.json({ success: true });
}
