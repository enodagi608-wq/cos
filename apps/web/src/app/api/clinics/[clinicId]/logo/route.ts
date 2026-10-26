export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { forbidden, badRequest } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'];

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ clinicId: string }> },
) {
  const { clinicId } = await params;
  const { supabase, role } = await requireClinicAccess(clinicId);

  if (role !== 'owner' && role !== 'manager') {
    return forbidden('Only owner or manager can update clinic logo');
  }

  const formData = await request.formData();
  const file = formData.get('file');

  if (!file || !(file instanceof File)) {
    return badRequest('File is required');
  }

  if (!ALLOWED_TYPES.includes(file.type)) {
    return badRequest('Invalid file type. Allowed: JPEG, PNG, GIF, WebP, SVG');
  }

  if (file.size > MAX_FILE_SIZE) {
    return badRequest('File size must not exceed 5MB');
  }

  const fileExt = file.name.split('.').pop() ?? 'png';
  const filePath = `${clinicId}/logo-${Date.now()}.${fileExt}`;

  const { error: uploadError } = await supabase.storage
    .from('clinic-logos')
    .upload(filePath, file, {
      contentType: file.type,
      upsert: true,
    });

  if (uploadError) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: uploadError.message }, { status: 500 });
  }

  const { data: urlData } = await supabase.storage
    .from('clinic-logos')
    .createSignedUrl(filePath, 31536000);

  if (!urlData) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to generate signed URL' }, { status: 500 });
  }

  const { data: oldClinic } = await supabase
    .from('clinics')
    .select('logo_url')
    .eq('id', clinicId)
    .single();

  const { error: updateError } = await supabase
    .from('clinics')
    .update({ logo_url: urlData.signedUrl })
    .eq('id', clinicId);

  if (updateError) {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: updateError.message }, { status: 500 });
  }

  await writeAuditLog({
    clinic_id: clinicId,
    action: 'UPDATE',
    entity_type: 'clinic_logo',
    entity_id: clinicId,
    old_values: { logo_url: oldClinic?.logo_url ?? null },
    new_values: { logo_url: urlData.signedUrl },
  });

  return NextResponse.json({ logo_url: urlData.signedUrl });
}
