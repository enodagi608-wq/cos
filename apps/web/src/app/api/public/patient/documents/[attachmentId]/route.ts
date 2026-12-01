export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getServiceClient } from '@/lib/supabase/service';
import { badRequest, forbidden, internalError, notFound, unauthorized } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { assertUuid } from '@/lib/api/security';

const SIGNED_URL_EXPIRY_SECONDS = 120;

function normalizePrivateStoragePath(fileUrl: string): string | null {
  const trimmed = fileUrl.trim();
  if (!trimmed || trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('/')) {
    return null;
  }
  const withoutBucket = trimmed.startsWith('patient-documents/')
    ? trimmed.slice('patient-documents/'.length)
    : trimmed;
  if (!withoutBucket || withoutBucket.includes('..') || withoutBucket.startsWith('/')) {
    return null;
  }
  return withoutBucket;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ attachmentId: string }> },
) {
  try {
    rateLimitOrThrow(request, 'patient-document-download', 30, 60_000);
    const { attachmentId } = await params;
    assertUuid(attachmentId, 'document ID');

    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return unauthorized('Not signed in');

    const serviceClient = getServiceClient();

    const { data: patients, error: patientsError } = await serviceClient
      .from('patients')
      .select('id')
      .eq('auth_uid', user.id)
      .is('deleted_at', null)
      .limit(20);

    if (patientsError) return internalError(patientsError.message);
    if (!patients || patients.length === 0) {
      return unauthorized('No patient account linked');
    }

    const ownedPatientIds = new Set(patients.map((p) => String(p.id)));

    const { data: attachment, error: attachmentError } = await serviceClient
      .from('attachments')
      .select('id, clinic_id, patient_id, medical_record_id, file_url, file_type, file_size')
      .eq('id', attachmentId)
      .maybeSingle();

    if (attachmentError) return internalError(attachmentError.message);
    if (!attachment) return notFound('Document not found');

    let ownerPatientId = attachment.patient_id as string | null;
    if (!ownerPatientId && attachment.medical_record_id) {
      const { data: record } = await serviceClient
        .from('medical_records')
        .select('patient_id')
        .eq('id', attachment.medical_record_id)
        .maybeSingle();
      ownerPatientId = (record?.patient_id as string | null) ?? null;
    }

    if (!ownerPatientId || !ownedPatientIds.has(ownerPatientId)) {
      return forbidden('You do not have permission to access this document');
    }

    const storagePath = normalizePrivateStoragePath(String(attachment.file_url ?? ''));
    if (!storagePath) {
      return badRequest('Document storage reference is invalid');
    }

    const { data: signed, error: signError } = await serviceClient.storage
      .from('patient-documents')
      .createSignedUrl(storagePath, SIGNED_URL_EXPIRY_SECONDS);

    if (signError || !signed?.signedUrl) {
      return internalError('Unable to generate secure download link');
    }

    return NextResponse.json(
      {
        data: {
          id: attachment.id,
          signedUrl: signed.signedUrl,
          fileType: attachment.file_type,
          fileSize: attachment.file_size ?? null,
          expiresIn: SIGNED_URL_EXPIRY_SECONDS,
        },
      },
      { headers: { 'Cache-Control': 'no-store, private' } },
    );
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
