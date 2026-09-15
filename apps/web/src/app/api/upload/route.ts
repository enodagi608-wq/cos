import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/api/utils';
import { uploadFile, validateFile } from '@/lib/upload';
import { writeAuditLog } from '@/lib/audit';
import { badRequest, internalError } from '@/lib/api/errors';
import { enforceQuota, trackUsage, QuotaExceededError } from '@/lib/billing/enforce';

const ALLOWED_BUCKETS = ['clinic-logos', 'doctor-photos', 'patient-documents', 'patient-consents'] as const;

export async function POST(request: NextRequest) {
  try {
    await requireAuth();

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    if (!file) return badRequest('File is required');

    const bucket = formData.get('bucket') as string;
    const clinicId = formData.get('clinic_id') as string;
    const entityId = formData.get('entity_id') as string | undefined;

    if (!bucket || !ALLOWED_BUCKETS.includes(bucket as typeof ALLOWED_BUCKETS[number])) {
      return badRequest('Invalid bucket');
    }
    if (!clinicId) return badRequest('clinic_id is required');

    const validationError = validateFile(file, bucket);
    if (validationError) return badRequest(validationError);

    try {
      await enforceQuota(clinicId, 'storage_bytes', file.size);
    } catch (quotaError) {
      if (quotaError instanceof QuotaExceededError) {
        return NextResponse.json(
          { code: 'QUOTA_EXCEEDED', message: 'Storage limit reached for your plan. Upgrade to increase storage.' },
          { status: 403 },
        );
      }
      throw quotaError;
    }

    const result = await uploadFile(file, bucket, clinicId, entityId);

    await trackUsage(clinicId, 'storage_bytes', file.size);

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'CREATE',
      entity_type: 'file',
      entity_id: result.path,
      new_values: { bucket, url: result.url },
    });

    return NextResponse.json(result);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    if (error instanceof Error) {
      return NextResponse.json({ code: 'UPLOAD_ERROR', message: error.message }, { status: 400 });
    }
    return internalError();
  }
}
