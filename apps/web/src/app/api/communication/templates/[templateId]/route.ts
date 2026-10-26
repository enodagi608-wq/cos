export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { templateUpdateSchema } from '@/lib/validators/template';
import { fromZodError, badRequest, notFound } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

async function getOwnedTemplate(supabase: Awaited<ReturnType<typeof requireClinicAccess>>['supabase'], clinicId: string, templateId: string) {
  const { data } = await supabase
    .from('notification_templates')
    .select('*')
    .eq('id', templateId)
    .eq('clinic_id', clinicId)
    .single();
  return data;
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ templateId: string }> }) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();
    const { templateId } = await params;

    const template = await getOwnedTemplate(supabase, clinicId, templateId);
    if (!template) return notFound('Template not found');

    return NextResponse.json(template);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ templateId: string }> }) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();
    const { templateId } = await params;

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = templateUpdateSchema.safeParse({ ...body, id: templateId });
    if (!parsed.success) return fromZodError(parsed.error);

    const existing = await getOwnedTemplate(supabase, clinicId, templateId);
    if (!existing) return notFound('Template not found');
    if (existing.clinic_id === null) return badRequest('System templates cannot be edited');

    const { id: _omittedId, ...updates } = parsed.data;
    void _omittedId;

    const { data, error } = await supabase
      .from('notification_templates')
      .update(updates)
      .eq('id', templateId)
      .eq('clinic_id', clinicId)
      .select()
      .single();

    if (error) return badRequest(error.message);

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'UPDATE',
      entity_type: 'notification_template',
      entity_id: templateId,
      old_values: { code: existing.code, channel: existing.channel },
      new_values: updates,
    });

    return NextResponse.json(data);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ templateId: string }> }) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();
    const { templateId } = await params;

    const existing = await getOwnedTemplate(supabase, clinicId, templateId);
    if (!existing) return notFound('Template not found');
    if (existing.clinic_id === null) return badRequest('System templates cannot be deleted');

    const { error } = await supabase
      .from('notification_templates')
      .delete()
      .eq('id', templateId)
      .eq('clinic_id', clinicId);

    if (error) return badRequest(error.message);

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'DELETE',
      entity_type: 'notification_template',
      entity_id: templateId,
      old_values: { code: existing.code, channel: existing.channel },
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
