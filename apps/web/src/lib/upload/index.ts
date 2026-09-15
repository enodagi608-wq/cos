import { createServerSupabaseClient } from '@/lib/supabase/server';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const ALLOWED_DOCUMENT_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const MAX_DOCUMENT_SIZE = 20 * 1024 * 1024;

export interface UploadResult {
  url: string;
  signedUrl: string;
  path: string;
}

export interface UploadOptions {
  bucket: string;
  maxSize?: number;
  allowedTypes?: string[];
  folder?: string;
}

const BUCKET_CONFIGS: Record<string, UploadOptions> = {
  'clinic-logos': {
    bucket: 'clinic-logos',
    maxSize: MAX_IMAGE_SIZE,
    allowedTypes: ALLOWED_IMAGE_TYPES,
  },
  'doctor-photos': {
    bucket: 'doctor-photos',
    maxSize: MAX_IMAGE_SIZE,
    allowedTypes: ALLOWED_IMAGE_TYPES,
  },
  'patient-documents': {
    bucket: 'patient-documents',
    maxSize: MAX_DOCUMENT_SIZE,
    allowedTypes: ALLOWED_DOCUMENT_TYPES,
    folder: 'documents',
  },
  'patient-consents': {
    bucket: 'patient-documents',
    maxSize: MAX_DOCUMENT_SIZE,
    allowedTypes: ['application/pdf', 'image/jpeg', 'image/png'],
    folder: 'consents',
  },
};

export function validateFile(file: File, bucket: string): string | null {
  const config = BUCKET_CONFIGS[bucket];
  if (!config) return `Unknown bucket: ${bucket}`;

  if (!config.allowedTypes?.includes(file.type)) {
    return `Invalid file type: ${file.type}. Allowed: ${config.allowedTypes?.join(', ')}`;
  }

  if (file.size > (config.maxSize ?? MAX_IMAGE_SIZE)) {
    const maxMB = (config.maxSize ?? MAX_IMAGE_SIZE) / (1024 * 1024);
    return `File too large. Maximum size: ${maxMB}MB`;
  }

  return null;
}

export async function uploadFile(
  file: File,
  bucket: string,
  clinicId: string,
  entityId?: string,
): Promise<UploadResult> {
  const supabase = await createServerSupabaseClient();

  const validationError = validateFile(file, bucket);
  if (validationError) {
    throw new Error(validationError);
  }

  const ext = file.name.split('.').pop() || 'bin';
  const folder = BUCKET_CONFIGS[bucket]?.folder ?? '';
  const entityPrefix = entityId ? `${entityId}/` : '';
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 8);
  const filePath = folder
    ? `${folder}/${entityPrefix}${timestamp}-${random}.${ext}`
    : `${entityPrefix}${clinicId}/${timestamp}-${random}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Upload failed: ${uploadError.message}`);
  }

  const { data: urlData } = supabase.storage
    .from(bucket)
    .getPublicUrl(filePath);

  const { data: signedData } = await supabase.storage
    .from(bucket)
    .createSignedUrl(filePath, 3600);

  return {
    url: urlData?.publicUrl ?? '',
    signedUrl: signedData?.signedUrl ?? '',
    path: filePath,
  };
}

export async function getSignedUrl(bucket: string, path: string, expiresIn = 3600): Promise<string | null> {
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, expiresIn);
  return data?.signedUrl ?? null;
}

export async function deleteFile(bucket: string, path: string): Promise<void> {
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.storage
    .from(bucket)
    .remove([path]);

  if (error) {
    console.error(`File delete failed: ${error.message}`);
  }
}
