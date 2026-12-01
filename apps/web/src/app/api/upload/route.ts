export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { uploadFile, validateFileSignature } from '@/lib/upload';
import { writeAuditLog } from '@/lib/audit';
import { badRequest, forbidden, internalError, notFound } from '@/lib/api/errors';
import { enforceQuota, trackUsage, QuotaExceededError } from '@/lib/billing/enforce';
import { assertSameOrigin } from '@/lib/api/security';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';

const ALLOWED_BUCKETS = ['clinic-logos', 'doctor-photos', 'patient-documents', 'patient-consents'] as const;

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    rateLimitOrThrow(request, 'file-upload', 20, 60_000);

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    if (!file) return badRequest('File is required');

    const bucketValue = formData.get('bucket');
    const clinicValue = formData.get('clinic_id');
    const entityValue = formData.get('entity_id');
    const bucket = typeof bucketValue === 'string' ? bucketValue : '';
    const clinicId = typeof clinicValue === 'string' ? clinicValue : '';
    const entityId = typeof entityValue === 'string' ? entityValue : undefined;

    if (!bucket || !ALLOWED_BUCKETS.includes(bucket as typeof ALLOWED_BUCKETS[number])) {
      return badRequest('Invalid bucket');
    }
    if (!clinicId) return badRequest('clinic_id is required');

    const { supabase, clinicId: authorizedClinicId, role } = await requireClinicAccess(clinicId);
    const roleScopes: Record<string, string[]> = {
      'clinic-logos': ['owner', 'manager'],
      'doctor-photos': ['owner', 'manager'],
      'patient-documents': ['owner', 'manager', 'doctor', 'nurse'],
      'patient-consents': ['owner', 'manager', 'doctor', 'nurse'],
    };
    if (!roleScopes[bucket]?.includes(role)) return forbidden('Your clinic role cannot upload this file type');

    if (bucket === 'patient-documents' || bucket === 'patient-consents') {
      if (!entityId || !/^[0-9a-f-]{36}$/i.test(entityId)) return badRequest('A patient ID is required');
      const { data: patient } = await supabase
        .from('patients')
        .select('id')
        .eq('id', entityId)
        .eq('clinic_id', authorizedClinicId)
        .maybeSingle();
      if (!patient) return notFound('Patient not found');
    } else if (bucket === 'doctor-photos' && entityId) {
      const { data: doctor } = await supabase
        .from('doctors')
        .select('id')
        .eq('id', entityId)
        .eq('clinic_id', authorizedClinicId)
        .maybeSingle();
      if (!doctor) return notFound('Doctor not found');
    }

    const validationError = await validateFileSignature(file, bucket);
    if (validationError) return badRequest(validationError);

    try {
      await enforceQuota(authorizedClinicId, 'storage_bytes', file.size);
    } catch (quotaError) {
      if (quotaError instanceof QuotaExceededError) {
        return NextResponse.json(
          { code: 'QUOTA_EXCEEDED', message: 'Storage limit reached for your plan. Upgrade to increase storage.' },
          { status: 403 },
        );
      }
      throw quotaError;
    }

    const result = await uploadFile(file, bucket, authorizedClinicId, entityId);

    await trackUsage(authorizedClinicId, 'storage_bytes', file.size);

    await writeAuditLog({
      clinic_id: authorizedClinicId,
      action: 'CREATE',
      entity_type: 'file',
      entity_id: entityId ?? result.path,
      new_values: { bucket, file_size: file.size, mime_type: file.type },
    });

    return NextResponse.json(result);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    if (error instanceof Error) {
      return NextResponse.json({ code: 'UPLOAD_ERROR', message: 'Unable to upload file' }, { status: 400 });
    }
    return internalError();
  }
}
