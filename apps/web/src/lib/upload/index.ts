import { createServerSupabaseClient } from '@/lib/supabase/server';
import { randomUUID } from 'node:crypto';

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
// Supabase storage.file_size_limit is 10 MB in supabase/config.toml.
const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024;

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

function matchesBytes(bytes: Uint8Array, expected: number[], offset = 0): boolean {
  if (bytes.length < offset + expected.length) return false;
  return expected.every((b, idx) => bytes[offset + idx] === b);
}

/**
 * Verifies the actual binary magic signature of an uploaded file matches its declared MIME type.
 */
export async function validateFileSignature(file: File, bucket: string): Promise<string | null> {
  const basicError = validateFile(file, bucket);
  if (basicError) return basicError;

  if (typeof file.slice !== 'function') {
    return null;
  }

  const headerBuffer = await file.slice(0, 16).arrayBuffer();
  const bytes = new Uint8Array(headerBuffer);

  switch (file.type) {
    case 'image/jpeg':
      return matchesBytes(bytes, [0xff, 0xd8, 0xff]) ? null : 'File content does not match JPEG signature';
    case 'image/png':
      return matchesBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
        ? null
        : 'File content does not match PNG signature';
    case 'image/gif':
      return matchesBytes(bytes, [0x47, 0x49, 0x46, 0x38]) ? null : 'File content does not match GIF signature';
    case 'image/webp':
      return matchesBytes(bytes, [0x52, 0x49, 0x46, 0x46]) && matchesBytes(bytes, [0x57, 0x45, 0x42, 0x50], 8)
        ? null
        : 'File content does not match WebP signature';
    case 'application/pdf':
      return matchesBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]) ? null : 'File content does not match PDF signature';
    case 'application/msword':
      return matchesBytes(bytes, [0xd0, 0xcf, 0x11, 0xe0]) ? null : 'File content does not match DOC signature';
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      return matchesBytes(bytes, [0x50, 0x4b, 0x03, 0x04]) ? null : 'File content does not match DOCX signature';
    default:
      return 'Unsupported file type';
  }
}

export function buildStoragePath(
  bucket: string,
  clinicId: string,
  entityId: string | undefined,
  fileName: string,
  objectId = randomUUID(),
): string {
  const config = BUCKET_CONFIGS[bucket];
  if (!config) throw new Error('Unsupported upload category');
  const ext = (fileName.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10) || 'bin';
  const folder = config.folder ? `${config.folder}/` : '';
  const entityPrefix = entityId ? `${entityId}/` : '';
  return `${clinicId}/${folder}${entityPrefix}${objectId}.${ext}`;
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

  const config = BUCKET_CONFIGS[bucket];
  if (!config) throw new Error('Unsupported upload category');

  const filePath = buildStoragePath(bucket, clinicId, entityId, file.name);
  const storageBucket = config.bucket;
  const isPrivate = bucket === 'patient-documents' || bucket === 'patient-consents';

  const { error: uploadError } = await supabase.storage
    .from(storageBucket)
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Upload failed: ${uploadError.message}`);
  }

  const { data: urlData } = supabase.storage
    .from(storageBucket)
    .getPublicUrl(filePath);

  const { data: signedData } = await supabase.storage
    .from(storageBucket)
    .createSignedUrl(filePath, isPrivate ? 300 : 3600);

  return {
    // Private clinical files never receive a public URL.
    url: isPrivate ? '' : urlData?.publicUrl ?? '',
    signedUrl: signedData?.signedUrl ?? '',
    path: filePath,
  };
}

export async function getSignedUrl(bucket: string, path: string, expiresIn = 3600): Promise<string | null> {
  const config = BUCKET_CONFIGS[bucket];
  if (!config) return null;
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase.storage
    .from(config.bucket)
    .createSignedUrl(path, Math.min(expiresIn, 300));
  return data?.signedUrl ?? null;
}

export async function deleteFile(bucket: string, path: string): Promise<void> {
  const config = BUCKET_CONFIGS[bucket];
  if (!config) return;
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.storage
    .from(config.bucket)
    .remove([path]);

  if (error) {
    console.error(`File delete failed: ${error.message}`);
  }
}
